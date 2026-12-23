import {
  createView,
  drawChart,
  escape,
  format,
  percent,
  plural,
  readable,
  viewOfSimulation,
  type AnalyticsSettings,
  type Chart,
  type SimulationReport,
  type ViewCard,
} from '@boardgame-studio/runtime-batch';
import { SCRIPT, STYLE } from './report-style.js';

/** How many failed matches the page lists. The report file has all of them. */
const MAX_FAILURES = 50;

/**
 * Shows a report as one HTML page, with everything in it. It opens without a server and without the
 * internet. `settings` is the `analytics.json` of the game.
 */
export function renderReportPage(report: SimulationReport, settings?: AnalyticsSettings): string {
  const { game, experiment, summary } = report;
  const finished = summary.endings.won + summary.endings.withoutWinner;
  const view = viewOfSimulation(report);
  const sections = [
    ...createView(view, settings).map(({ title, cards }) => section(title, ...cards.map(card))),
    section('Metrics that broke', metricProblems(report)),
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
<p>${escape(view.bots.join(' · '))}</p>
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

function card({ title, description, spec }: ViewCard): string {
  const chart = drawChart(title, spec);
  const head = `<h3>${escape(title)}</h3><p>${escape(description)}</p>`;
  if (chart.svg === null) return `<article>${head}${table(chart.table)}</article>`;
  const legend = (chart.legend ?? [])
    .map(({ name, color }) => `<li><i class="key-${String(color)}"></i>${escape(name)}</li>`)
    .join('');
  return `<article>${head}${legend === '' ? '' : `<ul class="legend">${legend}</ul>`}<div class="plot">${chart.svg}</div><details><summary>Table</summary>${table(chart.table)}</details></article>`;
}

function table({ head, rows }: Chart['table']): string {
  return `<div class="scroll"><table><thead><tr>${head.map((cell) => `<th scope="col">${escape(cell)}</th>`).join('')}</tr></thead><tbody>${rows
    .map(
      ([first = '', ...rest]) =>
        `<tr><th scope="row">${escape(first)}</th>${rest.map((cell) => `<td>${escape(cell)}</td>`).join('')}</tr>`,
    )
    .join('')}</tbody></table></div>`;
}

function metricProblems({ metrics, summary }: SimulationReport): string {
  if (summary.problems.length === 0) return '';
  return `<article class="wide"><h3>What went wrong</h3><p>The other numbers do not need them.</p>${table(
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
