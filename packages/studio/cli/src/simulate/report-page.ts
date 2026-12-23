import type { SimulationReport, Wins } from '@boardgame-studio/runtime-batch';
import {
  escape,
  format,
  heatmap,
  histogram,
  lines,
  pairs,
  percent,
  shareBars,
  spreads,
  stackedShares,
  type Chart,
  type Series,
} from './charts.js';
import { SCRIPT, STYLE } from './report-style.js';

type Summary = SimulationReport['summary'];
type Distribution = Summary['distributions'][number];

/** `PLACE_MARK` as `Place mark`. */
const readable = (type: string) => {
  const words = type.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
const plural = (count: number, one: string, many = `${one}s`) =>
  `${format(count)} ${count === 1 ? one : many}`;
const TENTHS = Array.from({ length: 10 }, (_item, part) => `${String((part + 1) * 10)}%`);
/** More lines or colors than this cannot be told apart. */
const MAX_SERIES = 8;
/** A rate from fewer matches than this jumps too much to draw. */
const MIN_MATCHES = 20;
/** How many failed matches the page lists. The report file has all of them. */
const MAX_FAILURES = 50;

/**
 * Shows a report as one HTML page, with everything in it. It opens without a server and without the
 * internet.
 */
export function renderReportPage(report: SimulationReport): string {
  const { game, experiment, summary } = report;
  const finished = summary.endings.won + summary.endings.withoutWinner;
  const seatNames = experiment.bots.map((_bot, seat) => `Seat ${String(seat + 1)}`);
  const bots = nameBots(report.botNames);
  const mixed = new Set(experiment.bots).size > 1;
  const sections = [
    section(
      'Who wins',
      card(
        'Wins by seat',
        'How often each seat won. The thin line is the range that the real rate is in, with a confidence of 95%.',
        finished > 0 && winBars('Wins by seat', seatNames, summary.seats),
      ),
      card(
        'Wins by bot',
        experiment.rotateSeats === true
          ? 'The bots changed seats after each match, so a strong seat helps all of them.'
          : 'The bots kept their seats, so this also shows how strong the seats are.',
        mixed && finished > 0 && winBars('Wins by bot', bots, summary.bots),
      ),
      card(
        'Wins of each bot in each seat',
        'The share of its matches in that seat that the bot won.',
        mixed &&
          experiment.rotateSeats === true &&
          finished > 0 &&
          heatmap(
            'Wins of each bot in each seat',
            seatNames,
            bots.map((label, bot) => ({
              label,
              cells: (summary.botsBySeat[bot] ?? []).map(({ rate, wins, played }) => ({
                share: rate,
                detail: `${format(wins)} of ${format(played)}`,
              })),
            })),
          ),
      ),
      card(
        'How the win rate settles',
        'The win rate of each seat after more and more matches. When the lines are still moving at the end, play more matches.',
        finished >= 20 && seatNames.length <= MAX_SERIES && settling(report, seatNames),
      ),
    ),
    section(
      'Length',
      ...['turns', 'commands'].map((id) => distributionCard(report, id, seatNames, bots, mixed)),
    ),
    section(
      'Scores',
      ...['score', 'margin'].map((id) => distributionCard(report, id, seatNames, bots, mixed)),
    ),
    section(
      'Decisions',
      card(
        'Choices through the match',
        'The average number of legal actions at a decision, in each tenth of a match.',
        summary.choicesByPart.some((value) => value !== null) &&
          lines(
            'Choices through the match',
            [{ name: 'Legal actions', values: summary.choicesByPart }],
            TENTHS,
            { from: 0, axis: 'Part of the match' },
          ),
      ),
      ...['choices', 'forced'].map((id) => distributionCard(report, id, seatNames, bots, mixed)),
    ),
    actionSection(summary, mixed ? bots : null),
    section(
      'Metrics of the game',
      ...report.metrics
        .filter(({ source }) => source === 'game')
        .flatMap(({ id }) => [
          ...timelineCards(report, id, seatNames, mixed ? bots : null),
          distributionCard(report, id, seatNames, bots, mixed),
          ...wordCards(report, id),
        ]),
      metricProblems(report),
    ),
    section('Matches to look at', notable(report), failures(report)),
    definitions(report),
  ];

  const unfinished = summary.endings.unfinished;
  const title = `${game.name}: ${plural(summary.matches, 'match', 'matches')}`;
  const turns = summary.distributions.find(({ metric }) => metric === 'turns')?.all;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
<header>
<p class="kind">Simulation report</p>
<h1>${escape(game.name)}</h1>
<p>${escape(bots.join(' · '))}</p>
<dl class="facts">
${fact('Rules version', String(game.version))}
${fact('Seed', experiment.seed)}
${fact('Seats', experiment.rotateSeats === true ? 'Bots change seats' : 'Bots keep their seats')}
${game.commit === null ? '' : fact('Commit', `${game.commit.slice(0, 10)}${game.hasChanges === true ? ', with changes' : ''}`)}
${experiment.options === undefined ? '' : fact('Options', JSON.stringify(experiment.options))}
${fact('Made', `${report.createdAt.slice(0, 16).replace('T', ' ')} UTC`)}
</dl>
${report.cancelled ? `<p class="note"><b>Stopped early.</b> ${format(summary.matches)} of ${format(experiment.matches)} matches were over.</p>` : ''}
</header>
<div class="tiles">
${tile('Matches', format(summary.matches), `in ${format(report.duration / 1000)} seconds`)}
${tile('Finished', summary.matches ? percent(finished / summary.matches) : '–', summary.endings.withoutWinner ? `${format(summary.endings.withoutWinner)} without a winner` : 'all with a winner')}
${tile('Turns', format(turns?.median), turns ? `median, 90% from ${format(turns.p5)} to ${format(turns.p95)}` : 'no finished match')}
${tile('Failed', format(summary.endings.failed), unfinished ? `and ${format(unfinished)} stopped at the limit` : summary.endings.failed ? 'listed below' : 'no match broke')}
</div>
${sections.join('\n')}
<footer>
<p>These numbers come from ${escape(plural(summary.matches, 'match', 'matches'))} of bots, not of people. They say how the game behaves with these bots and this seed. Stronger or weaker bots can give other numbers. Made with Boardgame Studio ${escape(report.engineVersion)}.</p>
</footer>
</main>
<div id="tip" role="status" hidden></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

/** Two seats with the same bot get a number, so that the reader can tell them apart. */
function nameBots(names: readonly string[]): string[] {
  return names.map((name, index) => {
    if (names.filter((other) => other === name).length === 1) return name;
    const before = names.slice(0, index).filter((other) => other === name).length;
    return `${name} (${String(before + 1)})`;
  });
}

const fact = (name: string, value: string) =>
  `<div><dt>${escape(name)}</dt><dd>${escape(value)}</dd></div>`;
const tile = (name: string, value: string, detail: string) =>
  `<div class="tile"><p>${escape(name)}</p><strong>${escape(value)}</strong><p>${escape(detail)}</p></div>`;

function section(name: string, ...cards: readonly string[]): string {
  const content = cards.filter((html) => html !== '').join('\n');
  return content === ''
    ? ''
    : `<section><h2>${escape(name)}</h2><div class="cards">${content}</div></section>`;
}

/** Nothing when there is no chart: an empty one says less than none. */
function card(name: string, description: string, chart: Chart | false | undefined): string {
  if (!chart) return '';
  const legend = (chart.legend ?? [])
    .map(({ name: own, color }) => `<li><i class="key-${String(color)}"></i>${escape(own)}</li>`)
    .join('');
  return `<article><h3>${escape(name)}</h3><p>${escape(description)}</p>${legend === '' ? '' : `<ul class="legend">${legend}</ul>`}<div class="plot">${chart.svg}</div><details><summary>Table</summary>${table(chart.table)}</details></article>`;
}

function table({ head, rows }: Chart['table']): string {
  return `<div class="scroll"><table><thead><tr>${head.map((cell) => `<th scope="col">${escape(cell)}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      ([first = '', ...rest]) =>
        `<tr><th scope="row">${escape(first)}</th>${rest.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`;
}

function winBars(name: string, labels: readonly string[], wins: readonly Wins[]): Chart {
  const total = wins.reduce((sum, { rate }) => sum + rate, 0);
  return shareBars(
    name,
    wins.map(({ rate, low, high, wins: won, played }, index) => ({
      label: labels[index] ?? '',
      share: rate,
      range: [low, high],
      detail: `${format(won)} of ${format(played)}`,
    })),
    { even: total / wins.length, head: ['', 'Win rate', 'Wins'] },
  );
}

function settling({ matches }: SimulationReport, names: readonly string[]): Chart {
  const results = matches.flatMap(({ winners }) => (winners === null ? [] : [winners]));
  const steps = Math.min(40, results.length);
  const after = Array.from({ length: steps }, (_item, step) =>
    Math.round(((step + 1) / steps) * results.length),
  );
  const series: Series[] = names.map((name, seat) => {
    let wins = 0;
    let read = 0;
    const values = after.map((count) => {
      for (; read < count; read += 1) if (results[read]?.includes(seat)) wins += 1;
      return wins / count;
    });
    return { name, values };
  });
  return lines('How the win rate settles', series, after.map(format), {
    write: percent,
    from: 0,
    axis: 'Finished matches',
  });
}

function distributionCard(
  { metrics, summary }: SimulationReport,
  id: string,
  seats: readonly string[],
  bots: readonly string[],
  mixed: boolean,
): string {
  const info = metrics.find((metric) => metric.id === id);
  const found = summary.distributions.find(({ metric }) => metric === id);
  if (!info || !found?.all) return '';
  const rows = [...rowsOf(seats, found.seats), ...(mixed ? rowsOf(bots, found.bots) : [])];
  if (rows.length > 0) return card(info.name, info.description, spreads(info.name, rows));
  const { start, step, all } = found;
  return card(
    info.name,
    info.description,
    histogram(info.name, info.name, { start, step, bins: all.bins }, all.median),
  );
}

function wordCards({ metrics, summary }: SimulationReport, id: string): string[] {
  const info = metrics.find((metric) => metric.id === id);
  const found = summary.words.find(({ metric }) => metric === id);
  if (!info || !found) return [];
  const what = info.per === 'player' ? 'player' : 'match';
  const won = found.rows.flatMap(({ word, wins }) =>
    wins && wins.played > 0 ? [{ word, ...wins }] : [],
  );
  return [
    card(
      info.name,
      info.description,
      shareBars(
        info.name,
        found.rows.map(({ word, count, share }) => ({
          label: word,
          share,
          detail: plural(count, what, what === 'match' ? 'matches' : 'players'),
        })),
        { head: ['', 'Share', 'How often'] },
      ),
    ),
    card(
      `${info.name}: who wins?`,
      'How often the players of each kind won. The thin line is the range that the real rate is in, with a confidence of 95%.',
      won.length > 1 &&
        shareBars(
          `${info.name}: who wins?`,
          won.map(({ word, rate, low, high, wins, played }) => ({
            label: word,
            share: rate,
            range: [low, high],
            detail: `${format(wins)} of ${format(played)}`,
          })),
          { head: ['', 'Win rate', 'Wins'] },
        ),
    ),
  ];
}

function metricProblems({ metrics, summary }: SimulationReport): string {
  if (summary.problems.length === 0) return '';
  return `<article class="wide"><h3>Metrics that broke</h3><p>The other numbers do not need them.</p>${table(
    {
      head: ['Metric', 'Matches', 'Message'],
      rows: summary.problems.map(({ metric, matches, message }) => [
        metrics.find(({ id }) => id === metric)?.name ?? metric,
        format(matches),
        message.slice(0, 300),
      ]),
    },
  )}</article>`;
}

const rowsOf = (names: readonly string[], groups: Distribution['seats']) =>
  groups.flatMap((group, index) => (group ? [{ ...group, label: names[index] ?? '' }] : []));

function actionSection({ actions, events }: Summary, bots: readonly string[] | null): string {
  const shown = actions.slice(0, 12);
  const main = actions.slice(0, actions.length > MAX_SERIES ? MAX_SERIES - 1 : MAX_SERIES);
  const rest = actions.slice(main.length);
  const finished = events.reduce((max, { matches }) => Math.max(max, matches), 0);
  const stack = [
    ...main.map(({ type, parts }) => ({ name: readable(type), counts: parts })),
    ...(rest.length > 0
      ? [
          {
            name: 'Others',
            counts: TENTHS.map((_name, part) =>
              rest.reduce((sum, { parts }) => sum + (parts[part] ?? 0), 0),
            ),
          },
        ]
      : []),
  ];
  const several = actions.length > 1;
  return section(
    'Actions',
    card(
      'What players do',
      `The share of each action in all commands.${actions.length > shown.length ? ` These are the ${String(shown.length)} most frequent of ${String(actions.length)}.` : ''}`,
      several &&
        shareBars(
          'What players do',
          shown.map(({ type, share, count, matches }) => ({
            label: readable(type),
            share,
            detail: `${format(count)} times, in ${plural(matches, 'match', 'matches')}`,
          })),
          { head: ['Action', 'Share', 'Used'] },
        ),
    ),
    card(
      'Actions through the match',
      'What players do in each tenth of a match, from the start to the end.',
      several && stackedShares('Actions through the match', stack, TENTHS, 'Part of the match'),
    ),
    card(
      'Winners and the others',
      'The share of each action in the commands of the winners, and in those of the other players. A gap can be a reason for winning, or only a sign of it.',
      several &&
        shown.some(({ winnersShare }) => winnersShare > 0) &&
        pairs(
          'Winners and the others',
          ['Winners', 'Others'],
          shown.map(({ type, winnersShare, othersShare }) => ({
            label: readable(type),
            a: winnersShare,
            b: othersShare,
          })),
        ),
    ),
    card(
      'Actions of each bot',
      'What each bot does, as a share of its own commands.',
      several &&
        bots !== null &&
        stackedShares(
          'Actions of each bot',
          [
            ...main.map(({ type, bots: counts }) => ({ name: readable(type), counts })),
            ...(rest.length > 0
              ? [
                  {
                    name: 'Others',
                    counts: bots.map((_name, bot) =>
                      rest.reduce((sum, action) => sum + (action.bots[bot] ?? 0), 0),
                    ),
                  },
                ]
              : []),
          ],
          bots,
          'Bot',
        ),
    ),
    events.length === 0
      ? ''
      : `<article><h3>What happens</h3><p>The events of the game, in finished matches.</p>${table({
          head: ['Event', 'In a match', 'Matches with it'],
          rows: events
            .slice(0, 20)
            .map(({ type, count, matches }) => [
              readable(type),
              format(count / Math.max(1, finished)),
              format(matches),
            ]),
        })}</article>`,
  );
}

function timelineCards(
  { metrics, summary }: SimulationReport,
  id: string,
  seats: readonly string[],
  bots: readonly string[] | null,
): string[] {
  const info = metrics.find((metric) => metric.id === id);
  const found = summary.timelines.find(({ metric }) => metric === id);
  if (!info || !found) return [];
  const points = found.all.mean.map((_value, point) => `${String(point * 5)}%`);
  // The bots say more than the seats when they differ.
  const [names, groups] = bots ? [bots, found.bots] : [seats, found.seats];
  const split = groups.length > 0 && groups.length <= MAX_SERIES;
  const series: Series[] = (split ? groups : [found.all]).map(({ mean, low, high }, index) => ({
    name: split ? (names[index] ?? '') : info.name,
    values: mean,
    // The bands of many lines hide each other.
    ...(split && groups.length > 2 ? {} : { band: [low, high] as const }),
  }));
  const rates = found.leaderWins?.map((rate) =>
    rate && rate.matches >= MIN_MATCHES ? rate : null,
  );
  return [
    card(
      `${info.name} through the match`,
      `${info.description} The line is the average${series.some(({ band }) => band) ? ', and half of all matches are in the band' : ''}.`,
      lines(`${info.name} through the match`, series, points, { axis: 'Part of the match' }),
    ),
    card(
      `${info.name}: does the leader win?`,
      `How often the player who is ahead at that point wins the match. A line that is high early means that the match is decided early. Points with fewer than ${String(MIN_MATCHES)} such matches are left out.`,
      rates?.some((rate) => rate !== null) &&
        lines(
          'How often the leader wins',
          [{ name: 'Leader wins', values: rates.map((rate) => rate?.rate ?? null) }],
          points,
          {
            write: percent,
            from: 0,
            to: 1,
            axis: 'Part of the match',
            reference: { name: 'By chance', value: 1 / seats.length },
            matches: rates.map((rate) => rate?.matches ?? null),
          },
        ),
    ),
  ];
}

/** Matches at the ends of the scale, which a designer may want to replay. */
function notable({ matches }: SimulationReport): string {
  const finished = matches.filter(({ winners }) => winners !== null);
  if (finished.length === 0) return '';
  const gap = ({ scores, winners }: (typeof matches)[number]) => {
    const known = scores ?? [];
    const best = known.find((score, seat) => winners?.includes(seat) && score !== null);
    const others = known.filter((score, seat) => !winners?.includes(seat) && score !== null);
    return typeof best === 'number' && others.length > 0
      ? Math.min(...others.map((score) => Math.abs((score ?? 0) - best)))
      : null;
  };
  const extreme = (valueOf: (match: (typeof matches)[number]) => number | null, sign: 1 | -1) =>
    finished.reduce<{ match: (typeof matches)[number]; value: number } | null>((found, match) => {
      const value = valueOf(match);
      if (value === null || (found && sign * value <= sign * found.value)) return found;
      return { match, value };
    }, null);
  const rows = (
    [
      ['Shortest', extreme(({ turns }) => turns, -1), 'turn', 'turns'],
      ['Longest', extreme(({ turns }) => turns, 1), 'turn', 'turns'],
      ['Closest', extreme(gap, -1), 'point apart', 'points apart'],
      ['Clearest', extreme(gap, 1), 'point apart', 'points apart'],
    ] as const
  ).flatMap(([name, found, one, many]) =>
    found
      ? [[name, String(found.match.index), found.match.seed, plural(found.value, one, many)]]
      : [],
  );
  return `<article><h3>Unusual matches</h3><p>The same seed and bots give the same match again.</p>${table({ head: ['', 'Match', 'Seed', ''], rows })}</article>`;
}

function failures({ matches, summary }: SimulationReport): string {
  const failed = matches.filter(({ failure }) => failure !== null);
  if (failed.length === 0) return '';
  const codes = Object.entries(summary.failures)
    .map(([code, count]) => `${readable(code)}: ${format(count)}`)
    .join(', ');
  return `<article class="wide"><h3>Failed matches</h3><p>${escape(codes)}.${failed.length > MAX_FAILURES ? ` These are the first ${String(MAX_FAILURES)}; the report file has all of them.` : ''}</p>${table(
    {
      head: ['Match', 'Seed', 'After', 'Reason', 'Message'],
      rows: failed
        .slice(0, MAX_FAILURES)
        .map(({ index, seed, commands, failure }) => [
          String(index),
          seed,
          plural(commands, 'command'),
          readable(failure?.code ?? ''),
          (failure?.message ?? '').slice(0, 300),
        ]),
    },
  )}</article>`;
}

function definitions({ metrics }: SimulationReport): string {
  return `<section><h2>What the numbers mean</h2><details><summary>${String(metrics.length)} metrics</summary>${table(
    {
      head: ['Metric', 'Version', 'Definition'],
      rows: metrics.map(({ name, version, description, source }) => [
        source === 'game' ? `${name} (from the game)` : name,
        String(version),
        description,
      ]),
    },
  )}</details></section>`;
}
