import {
  chartsOf,
  DEFAULT_ANALYTICS,
  type AnalyticsChart,
  type AnalyticsItem,
  type AnalyticsSettings,
} from './analytics.js';
import { format, type ChartSpec, type Series, type ShareRow } from './charts.js';
import type { SimulationReport, Summary, Wins } from './format.js';
import type { MetricInfo } from './metrics.js';

type Distribution = Summary['distributions'][number];
type By = 'all' | 'seat' | 'bot';

/** One chart with its texts, as plain data. `drawChart` makes a picture of it. */
export interface ViewCard {
  readonly metric: string;
  readonly chart: AnalyticsChart;
  readonly by: By;
  readonly title: string;
  readonly description: string;
  readonly spec: ChartSpec;
}
export interface ViewSection {
  readonly title: string;
  readonly cards: readonly ViewCard[];
}

/** The numbers of many matches, with the names that a person reads. */
export interface ViewSource {
  readonly summary: Summary;
  readonly metrics: readonly MetricInfo[];
  /** The names of the seats. */
  readonly seats: readonly string[];
  /** The names of the bots, in the order of the summary. */
  readonly bots: readonly string[];
  /** Whether the bots differ. The same bot in every seat has nothing to compare. */
  readonly mixed: boolean;
  /** Whether each bot played in each seat. */
  readonly rotated: boolean;
  /** The winning seats of each match, in the order of play. `null` for a match without a result. */
  readonly winners: readonly (readonly number[] | null)[];
}

const DEFAULT_SECTIONS: readonly { readonly title: string; readonly ids: readonly string[] }[] = [
  { title: 'Who wins', ids: ['win-rate', 'endings'] },
  { title: 'Length', ids: ['turns', 'commands'] },
  { title: 'Scores', ids: ['score', 'margin'] },
  { title: 'Decisions', ids: ['choices', 'forced'] },
  { title: 'Actions', ids: ['actions', 'events'] },
];
const GAME_SECTION = 'Metrics of the game';

/** Chooses and orders the charts of many matches, as `analytics.json` says. */
export function createView(
  source: ViewSource,
  { sections, hide, others }: AnalyticsSettings = DEFAULT_ANALYTICS,
): ViewSection[] {
  const find = (id: string) => source.metrics.find((metric) => metric.id === id);
  const show = (item: AnalyticsItem): ViewCard[] => {
    const wanted = typeof item === 'string' ? { metric: item } : item;
    const info = find(wanted.metric);
    if (!info) return [];
    const cards = cardsOf(source, info).filter(
      ({ chart, by }) =>
        (wanted.chart === undefined
          ? chart !== 'histogram' || !hasSpread(info)
          : chart === wanted.chart) &&
        (wanted.by === undefined || by === wanted.by),
    );
    return cards.map((card) => ({
      ...card,
      title: wanted.title ?? card.title,
      description: wanted.description ?? card.description,
    }));
  };
  const used = new Set([
    ...hide,
    ...sections.flatMap((section) =>
      section.show.map((item) => (typeof item === 'string' ? item : item.metric)),
    ),
  ]);
  const rest = [
    ...DEFAULT_SECTIONS,
    {
      title: GAME_SECTION,
      ids: source.metrics.flatMap(({ id, source: from }) => (from === 'game' ? [id] : [])),
    },
  ].map(({ title, ids }) => ({ title, show: ids.filter((id) => !used.has(id)) }));
  return [...sections, ...(others ? rest : [])]
    .map(({ title, show: items }) => ({ title, cards: items.flatMap(show) }))
    .filter(({ cards }) => cards.length > 0);
}

/** A histogram over all players says less than one line for each seat, so it is only on request. */
const hasSpread = (info: MetricInfo) => chartsOf(info).includes('spread');

/** What a report of a simulation shows. */
export function viewOfSimulation({
  summary,
  metrics,
  experiment,
  botNames,
  matches,
}: SimulationReport): ViewSource {
  return {
    summary,
    metrics,
    seats: experiment.bots.map((_bot, seat) => `Seat ${String(seat + 1)}`),
    bots: numberNames(botNames),
    mixed: new Set(experiment.bots).size > 1,
    rotated: experiment.rotateSeats === true,
    winners: matches.map(({ winners }) => winners),
  };
}

/** Two seats with the same bot get a number, so that the reader can tell them apart. */
export function numberNames(names: readonly string[]): string[] {
  return names.map((name, index) => {
    if (names.filter((other) => other === name).length === 1) return name;
    const before = names.slice(0, index).filter((other) => other === name).length;
    return `${name} (${String(before + 1)})`;
  });
}

/** `PLACE_MARK` as `Place mark`. */
export const readable = (type: string): string => {
  const words = type.replaceAll('_', ' ').toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
export const plural = (count: number, one: string, many = `${one}s`): string =>
  `${format(count)} ${count === 1 ? one : many}`;

const TENTHS = Array.from({ length: 10 }, (_item, part) => `${String((part + 1) * 10)}%`);
/** More lines or colors than this cannot be told apart. */
const MAX_SERIES = 8;
/** A rate from fewer matches than this jumps too much to draw. */
const MIN_MATCHES = 20;
const COURSE = 'Part of the match';
const RANGE = 'The thin line is the range that the real rate is in, with a confidence of 95%.';

/** Every chart of a metric that has something to show. */
function cardsOf(source: ViewSource, info: MetricInfo): ViewCard[] {
  const make = (
    chart: AnalyticsChart,
    by: By,
    title: string,
    description: string,
    spec: ChartSpec | false | null | undefined,
  ): ViewCard[] =>
    // Nothing when there is no data: an empty chart says less than none.
    spec ? [{ metric: info.id, chart, by, title, description, spec }] : [];

  if (info.source === 'platform') {
    if (info.id === 'win-rate') return winCards(source, make);
    if (info.id === 'endings') return endingCards(source, make);
    if (info.id === 'actions') return actionCards(source, make);
    if (info.id === 'events') return eventCards(source, make);
  }
  const { choicesByPart } = source.summary;
  return [
    ...(info.source === 'platform' && info.id === 'choices'
      ? make(
          'timeline',
          'all',
          'Choices through the match',
          'The average number of legal actions at a decision, in each tenth of a match.',
          choicesByPart.some((value) => value !== null) && {
            type: 'lines',
            series: [{ name: 'Legal actions', values: choicesByPart }],
            points: TENTHS,
            from: 0,
            axis: COURSE,
          },
        )
      : []),
    ...timelineCards(source, info, make),
    ...distributionCards(source, info, make),
    ...wordCards(source, info, make),
  ];
}
type Make = (
  chart: AnalyticsChart,
  by: By,
  title: string,
  description: string,
  spec: ChartSpec | false | null | undefined,
) => ViewCard[];

function winBars(labels: readonly string[], wins: readonly Wins[]): ChartSpec {
  const total = wins.reduce((sum, { rate }) => sum + rate, 0);
  return {
    type: 'bars',
    rows: wins.map((win, index) => rateRow(labels[index] ?? '', win)),
    even: total / wins.length,
    head: ['', 'Win rate', 'Wins'],
  };
}
const rateRow = (label: string, { rate, low, high, wins, played }: Wins): ShareRow => ({
  label,
  share: rate,
  range: [low, high],
  detail: `${format(wins)} of ${format(played)}`,
});

function winCards(source: ViewSource, make: Make): ViewCard[] {
  const { summary, seats, bots, mixed, rotated, winners } = source;
  const finished = summary.endings.won + summary.endings.withoutWinner;
  if (finished === 0) return [];
  return [
    ...make(
      'bars',
      'seat',
      'Wins by seat',
      `How often each seat won. ${RANGE}`,
      winBars(seats, summary.seats),
    ),
    ...make(
      'bars',
      'bot',
      'Wins by bot',
      rotated
        ? 'The bots changed seats after each match, so a strong seat helps all of them.'
        : 'The bots kept their seats, so this also shows how strong the seats are.',
      mixed && winBars(bots, summary.bots),
    ),
    ...make(
      'grid',
      'bot',
      'Wins of each bot in each seat',
      'The share of its matches in that seat that the bot won.',
      mixed &&
        rotated && {
          type: 'grid',
          columns: seats,
          rows: bots.map((label, bot) => ({
            label,
            cells: (summary.botsBySeat[bot] ?? []).map(({ rate, wins, played }) => ({
              share: rate,
              detail: `${format(wins)} of ${format(played)}`,
            })),
          })),
        },
    ),
    ...make(
      'timeline',
      'seat',
      'How the win rate settles',
      'The win rate of each seat after more and more matches. When the lines are still moving at the end, play more matches.',
      finished >= MIN_MATCHES && seats.length <= MAX_SERIES && settling(winners, seats),
    ),
  ];
}

function settling(winners: ViewSource['winners'], names: readonly string[]): ChartSpec {
  const results = winners.filter((seats) => seats !== null);
  const steps = Math.min(40, results.length);
  const after = Array.from({ length: steps }, (_item, step) =>
    Math.round(((step + 1) / steps) * results.length),
  );
  const series = names.map((name, seat): Series => {
    let wins = 0;
    let read = 0;
    const values = after.map((count) => {
      for (; read < count; read += 1) if (results[read]?.includes(seat)) wins += 1;
      return wins / count;
    });
    return { name, values };
  });
  return {
    type: 'lines',
    series,
    points: after.map(format),
    percent: true,
    from: 0,
    axis: 'Finished matches',
  };
}

function endingCards({ summary }: ViewSource, make: Make): ViewCard[] {
  const { won, withoutWinner, unfinished, failed } = summary.endings;
  const rows = [
    ['With a winner', won],
    ['Without a winner', withoutWinner],
    ['Not finished', unfinished],
    ['Failed', failed],
  ] as const;
  return make(
    'bars',
    'all',
    'How matches end',
    'A match that is not finished was stopped or left. A failed one broke.',
    // One bar of 100% is not a chart. The figures at the top of a page say it.
    rows.filter(([, count]) => count > 0).length > 1 && {
      type: 'bars',
      rows: rows.map(([label, count]) => ({
        label,
        share: count / summary.matches,
        detail: plural(count, 'match', 'matches'),
      })),
      head: ['Ending', 'Share', 'How often'],
    },
  );
}

function actionCards({ summary, bots, mixed }: ViewSource, make: Make): ViewCard[] {
  const { actions } = summary;
  // The only action of a game always has 100%.
  if (actions.length < 2) return [];
  const shown = actions.slice(0, 12);
  const main = actions.slice(0, actions.length > MAX_SERIES ? MAX_SERIES - 1 : MAX_SERIES);
  const rest = actions.slice(main.length);
  const stack = (
    columns: readonly string[],
    axis: string,
    countsOf: (action: (typeof actions)[number]) => readonly number[],
  ): ChartSpec => ({
    type: 'stacked',
    series: [
      ...main.map((action) => ({ name: readable(action.type), counts: countsOf(action) })),
      ...(rest.length > 0
        ? [
            {
              name: 'Others',
              counts: columns.map((_name, column) =>
                rest.reduce((sum, action) => sum + (countsOf(action)[column] ?? 0), 0),
              ),
            },
          ]
        : []),
    ],
    columns,
    axis,
  });
  return [
    ...make(
      'bars',
      'all',
      'What players do',
      `The share of each action in all commands.${actions.length > shown.length ? ` These are the ${String(shown.length)} most frequent of ${String(actions.length)}.` : ''}`,
      {
        type: 'bars',
        rows: shown.map(({ type, share, count, matches }) => ({
          label: readable(type),
          share,
          detail: `${format(count)} times, in ${plural(matches, 'match', 'matches')}`,
        })),
        head: ['Action', 'Share', 'Used'],
      },
    ),
    ...make(
      'timeline',
      'all',
      'Actions through the match',
      'What players do in each tenth of a match, from the start to the end.',
      stack(TENTHS, COURSE, ({ parts }) => parts),
    ),
    ...make(
      'winners',
      'all',
      'Winners and the others',
      'The share of each action in the commands of the winners, and in those of the other players. A gap can be a reason for winning, or only a sign of it.',
      shown.some(({ winnersShare }) => winnersShare > 0) && {
        type: 'pairs',
        names: ['Winners', 'Others'],
        rows: shown.map(({ type, winnersShare, othersShare }) => ({
          label: readable(type),
          a: winnersShare,
          b: othersShare,
        })),
      },
    ),
    ...make(
      'bars',
      'bot',
      'Actions of each bot',
      'What each bot does, as a share of its own commands.',
      mixed && stack(bots, 'Bot', (action) => action.bots),
    ),
  ];
}

function eventCards({ summary }: ViewSource, make: Make): ViewCard[] {
  const { events, endings } = summary;
  const finished = Math.max(1, endings.won + endings.withoutWinner);
  return make(
    'table',
    'all',
    'What happens',
    'The events of the game, in finished matches.',
    events.length > 0 && {
      type: 'table',
      head: ['Event', 'In a match', 'Matches with it'],
      rows: events
        .slice(0, 20)
        .map(({ type, count, matches }) => [
          readable(type),
          format(count / finished),
          format(matches),
        ]),
    },
  );
}

function distributionCards(
  { summary, seats, bots, mixed }: ViewSource,
  info: MetricInfo,
  make: Make,
): ViewCard[] {
  const found = summary.distributions.find(({ metric }) => metric === info.id);
  if (!found?.all) return [];
  const { start, step, all } = found;
  const spread = (rows: ReturnType<typeof rowsOf>): ChartSpec | false =>
    rows.length > 0 && { type: 'spread', rows };
  const bySeat = rowsOf(seats, found.seats);
  const byBot = mixed ? rowsOf(bots, found.bots) : [];
  return [
    ...make('spread', 'seat', info.name, info.description, spread(bySeat)),
    ...make('spread', 'bot', `${info.name} by bot`, info.description, spread(byBot)),
    ...make('histogram', 'all', info.name, info.description, {
      type: 'histogram',
      unit: info.name,
      start,
      step,
      bins: all.bins,
      median: all.median,
    }),
  ];
}
const rowsOf = (names: readonly string[], groups: Distribution['seats']) =>
  groups.flatMap((group, index) => (group ? [{ ...group, label: names[index] ?? '' }] : []));

function timelineCards(
  { summary, seats, bots, mixed }: ViewSource,
  info: MetricInfo,
  make: Make,
): ViewCard[] {
  const found = summary.timelines.find(({ metric }) => metric === info.id);
  if (!found) return [];
  const points = found.all.mean.map((_value, point) => `${String(point * 5)}%`);
  const title = `${info.name} through the match`;
  const course = (
    by: By,
    names: readonly string[],
    groups: readonly (typeof found.all)[],
    own: string,
  ) => {
    const series = groups.map(({ mean, low, high }, index): Series => ({
      name: names[index] ?? '',
      values: mean,
      // The bands of many lines hide each other.
      ...(groups.length > 2 ? {} : { band: [low, high] }),
    }));
    return make(
      'timeline',
      by,
      own,
      `${info.description} The line is the average${groups.length > 2 ? '' : ', and half of all matches are in the band'}.`,
      groups.length > 0 &&
        groups.length <= MAX_SERIES && { type: 'lines', series, points, axis: COURSE },
    );
  };
  const split = found.seats.length > 0;
  const rates = found.leaderWins?.map((rate) =>
    rate && rate.matches >= MIN_MATCHES ? rate : null,
  );
  return [
    ...(split ? [] : course('all', [info.name], [found.all], title)),
    ...course('seat', seats, found.seats, title),
    ...(mixed ? course('bot', bots, found.bots, `${title}, by bot`) : []),
    ...make(
      'leader',
      'all',
      `${info.name}: does the leader win?`,
      `How often the player who is ahead at that point wins the match. A line that is high early means that the match is decided early. Points with fewer than ${String(MIN_MATCHES)} such matches are left out.`,
      rates?.some((rate) => rate !== null) && {
        type: 'lines',
        series: [{ name: 'Leader wins', values: rates.map((rate) => rate?.rate ?? null) }],
        points,
        percent: true,
        from: 0,
        to: 1,
        axis: COURSE,
        reference: { name: 'By chance', value: 1 / seats.length },
        matches: rates.map((rate) => rate?.matches ?? null),
      },
    ),
  ];
}

function wordCards({ summary }: ViewSource, info: MetricInfo, make: Make): ViewCard[] {
  const found = summary.words.find(({ metric }) => metric === info.id);
  if (!found) return [];
  const perPlayer = info.per === 'player';
  const won = found.rows.flatMap(({ word, wins }) =>
    wins && wins.played > 0 ? [rateRow(word, wins)] : [],
  );
  return [
    ...make('bars', 'all', info.name, info.description, {
      type: 'bars',
      rows: found.rows.map(({ word, count, share }) => ({
        label: word,
        share,
        detail: perPlayer ? plural(count, 'player') : plural(count, 'match', 'matches'),
      })),
      head: ['', 'Share', 'How often'],
    }),
    ...make(
      'winners',
      'all',
      `${info.name}: who wins?`,
      `How often the players of each kind won. ${RANGE}`,
      won.length > 1 && { type: 'bars', rows: won, head: ['', 'Win rate', 'Wins'] },
    ),
  ];
}
