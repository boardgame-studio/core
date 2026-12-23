import {
  REPORT_PARTS as PARTS,
  REPORT_POINTS as POINTS,
  type MatchReport,
} from '@boardgame-studio/core-engine';
import { gameMetricId, type MetricInfo } from './metrics.js';
import type { Group, Summary, Wins } from './format.js';
import { binsFor, distributionOf, meanOf, percentile, shareRange } from './statistics.js';

/** A finished match, with everything by seat. */
interface Finished {
  readonly data: MatchReport;
  /** The bot in each seat, as its place in the groups. */
  readonly entries: readonly number[];
  readonly won: readonly boolean[];
  readonly scores: readonly (number | null)[];
}

/** One match of many, with who sat where. */
export interface CombinedMatch {
  /** `null` for a match that could not even start, or that a host had to stop. */
  readonly report: MatchReport | null;
  /** Why the match broke. The default is what the report says. */
  readonly failure?: { readonly code: string } | null;
  /** For each seat, the group of its player, from 0: a bot of an experiment, or for example people. */
  readonly entries: readonly number[];
}

/** What to combine, besides the matches. */
export interface CombineOptions {
  /** The number of seats, or the highest one when matches differ. */
  readonly seats: number;
  /** The number of groups that `entries` can name. */
  readonly groups: number;
  readonly metrics: readonly MetricInfo[];
}

/** Combines the reports of many matches, real or simulated, into numbers. */
export function combineReports(
  all: readonly CombinedMatch[],
  { seats, groups: groupCount, metrics }: CombineOptions,
): Summary {
  const matches = all.flatMap(({ report, entries }): Finished[] =>
    report?.ending !== 'finished'
      ? []
      : [
          {
            data: report,
            entries,
            won: report.players.map((_player, seat) => report.winners?.includes(seat) === true),
            scores: report.players.map((_player, seat) => report.scores?.[seat] ?? null),
          },
        ],
  );
  const places = Array.from({ length: seats }, (_item, place) => place);
  const kinds = Array.from({ length: groupCount }, (_item, place) => place);
  const own = metrics.filter(({ source }) => source === 'game');
  const failures: Record<string, number> = {};
  let failed = 0;
  for (const { report, failure = report?.failure } of all) {
    if (!failure) continue;
    failed += 1;
    failures[failure.code] = (failures[failure.code] ?? 0) + 1;
  }

  const winsWhere = (belongs: (match: Finished, seat: number) => boolean) => {
    let played = 0;
    let wins = 0;
    for (const match of matches) {
      match.won.forEach((won, seat) => {
        if (!belongs(match, seat)) return;
        played += 1;
        if (won) wins += 1;
      });
    }
    return winsOf(wins, played);
  };

  /** Splits the numbers of a metric by seat and by bot. */
  const spread = (
    metric: string,
    valuesOf: (match: Finished) => readonly (number | null)[],
    perPlayer = true,
  ) => {
    const found = matches.map((match) => ({ match, values: valuesOf(match) }));
    const pick = (belongs: (match: Finished, seat: number) => boolean) =>
      found.flatMap(({ match, values }) =>
        values.filter((value, seat): value is number => value !== null && belongs(match, seat)),
      );
    const all = pick(() => true);
    if (all.length === 0) return [];
    const bins = binsFor(all);
    const groups = (
      list: readonly number[],
      belongs: (match: Finished, seat: number, place: number) => boolean,
    ) =>
      perPlayer
        ? list.map((place) =>
            distributionOf(
              pick((match, seat) => belongs(match, seat, place)),
              bins,
            ),
          )
        : [];
    return [
      {
        metric,
        start: bins.start,
        step: bins.step,
        all: distributionOf(all, bins),
        seats: groups(places, (_match, seat, place) => seat === place),
        bots: groups(kinds, (match, seat, place) => match.entries[seat] === place),
      },
    ];
  };
  const single = (metric: string, valueOf: (match: Finished) => number | null) =>
    spread(metric, (match) => [valueOf(match)], false);

  return {
    matches: all.length,
    endings: {
      won: matches.filter(({ won }) => won.includes(true)).length,
      withoutWinner: matches.filter(({ won }) => !won.includes(true)).length,
      unfinished: all.length - matches.length - failed,
      failed,
    },
    failures,
    seats: places.map((place) => winsWhere((_match, seat) => seat === place)),
    bots: kinds.map((place) => winsWhere((match, seat) => match.entries[seat] === place)),
    botsBySeat: kinds.map((entry) =>
      places.map((place) =>
        winsWhere((match, seat) => seat === place && match.entries[seat] === entry),
      ),
    ),
    distributions: [
      ...single('commands', ({ data }) => data.commands),
      ...single('turns', ({ data }) => data.turns),
      ...single('margin', marginOf),
      ...spread('score', ({ scores }) => scores),
      ...spread('choices', ({ data }) =>
        data.players.map(({ choices, decisions }) => (decisions ? choices / decisions : null)),
      ),
      ...spread('forced', ({ data }) =>
        data.players.map(({ forced, decisions }) =>
          decisions ? (100 * forced) / decisions : null,
        ),
      ),
      ...own.flatMap(({ id, kind, per }) =>
        kind === 'number'
          ? spread(
              id,
              ({ data }) => (valuesOf(data, id)?.values ?? []) as (number | null)[],
              per === 'player',
            )
          : [],
      ),
    ],
    words: own.flatMap((metric) => summarizeWords(metric, matches, places, kinds)),
    problems: summarizeProblems(all),
    actions: summarizeActions(matches, places, kinds),
    choicesByPart: Array.from({ length: PARTS }, (_item, part) => {
      const counts = matches.map(({ data }) => data.choices[part]);
      const decisions = counts.reduce((sum, count) => sum + (count?.decisions ?? 0), 0);
      const choices = counts.reduce((sum, count) => sum + (count?.choices ?? 0), 0);
      return decisions === 0 ? null : choices / decisions;
    }),
    events: summarizeEvents(matches),
    timelines: own.flatMap((metric) => summarizeTimeline(metric, matches, places, kinds)),
  };
}

/** The values of a metric of the game, whose ID in a report has no `game.`. */
const valuesOf = (data: MatchReport, id: string) => data.metrics[id.slice(gameMetricId('').length)];

function winsOf(wins: number, played: number): Wins {
  const [low, high] = shareRange(wins, played);
  return { played, wins, rate: played === 0 ? 0 : wins / played, low, high };
}

function summarizeWords(
  metric: MetricInfo,
  matches: readonly Finished[],
  places: readonly number[],
  kinds: readonly number[],
): Summary['words'] {
  const { id, kind } = metric;
  if (kind === 'number') return [];
  const perPlayer = metric.per === 'player';
  const found = matches.flatMap(({ data, won, entries }) =>
    (valuesOf(data, id)?.values ?? []).flatMap((value, seat) =>
      value === null ? [] : [{ value, seat, entry: entries[seat], won: won[seat] === true }],
    ),
  );
  if (found.length === 0) return [];
  const words: readonly (readonly [word: string, value: string | boolean])[] =
    kind === 'word'
      ? (metric.words ?? []).map((word) => [word, word])
      : [
          ['Yes', true],
          ['No', false],
        ];
  return [
    {
      metric: id,
      rows: words.map(([word, value]) => {
        const own = found.filter((item) => item.value === value);
        const by = (
          list: readonly number[],
          belongs: (item: (typeof own)[number], place: number) => boolean,
        ) =>
          perPlayer ? list.map((place) => own.filter((item) => belongs(item, place)).length) : [];
        return {
          word,
          count: own.length,
          share: own.length / found.length,
          seats: by(places, ({ seat }, place) => seat === place),
          bots: by(kinds, ({ entry }, place) => entry === place),
          wins: perPlayer ? winsOf(own.filter(({ won }) => won).length, own.length) : null,
        };
      }),
    },
  ];
}

function summarizeProblems(matches: readonly CombinedMatch[]): Summary['problems'] {
  const problems = new Map<string, Summary['problems'][number]>();
  for (const { report } of matches) {
    for (const { metric, message } of report?.problems ?? []) {
      // One example is enough: the message can have other numbers in each match.
      const known = problems.get(metric) ?? { metric: gameMetricId(metric), message, matches: 0 };
      problems.set(metric, { ...known, matches: known.matches + 1 });
    }
  }
  return [...problems.values()];
}

/** The gap between a winner and the closest player who did not win, whichever score is better. */
function marginOf({ scores, won }: Finished): number | null {
  const ofWinner = scores.find((score, seat) => won[seat] === true && score !== null) ?? null;
  const others = scores.filter((score, seat) => won[seat] === false && score !== null);
  if (ofWinner === null || others.length === 0) return null;
  return Math.min(...others.map((score) => Math.abs((score ?? 0) - ofWinner)));
}

function summarizeActions(
  matches: readonly Finished[],
  places: readonly number[],
  kinds: readonly number[],
): Summary['actions'] {
  const types = new Set(matches.flatMap(({ data }) => data.actions.map(({ type }) => type)));
  const totals = { all: 0, winners: 0, others: 0 };
  const rows = [...types].sort().map((type) => {
    const row = {
      type,
      count: 0,
      matches: 0,
      seats: places.map(() => 0),
      bots: kinds.map(() => 0),
      winners: 0,
      others: 0,
      parts: Array<number>(PARTS).fill(0),
    };
    for (const { data, won, entries } of matches) {
      // Without a winner, nobody belongs to either side of the comparison.
      const decided = won.includes(true) && won.includes(false);
      const used = data.actions.filter((action) => action.type === type);
      if (used.length > 0) row.matches += 1;
      for (const { seat, parts } of used) {
        const count = parts.reduce((sum, value) => sum + value, 0);
        row.count += count;
        row.seats[seat] = (row.seats[seat] ?? 0) + count;
        const entry = entries[seat] ?? 0;
        row.bots[entry] = (row.bots[entry] ?? 0) + count;
        if (decided) row[won[seat] ? 'winners' : 'others'] += count;
        parts.forEach((value, part) => (row.parts[part] = (row.parts[part] ?? 0) + value));
      }
    }
    totals.all += row.count;
    totals.winners += row.winners;
    totals.others += row.others;
    return row;
  });
  const share = (count: number, total: number) => (total === 0 ? 0 : count / total);
  return rows
    .map(({ winners, others, ...row }) => ({
      ...row,
      share: share(row.count, totals.all),
      winnersShare: share(winners, totals.winners),
      othersShare: share(others, totals.others),
    }))
    .sort((a, b) => b.count - a.count || (a.type < b.type ? -1 : 1));
}

function summarizeEvents(matches: readonly Finished[]): Summary['events'] {
  const events = new Map<string, { type: string; count: number; matches: number }>();
  for (const { data } of matches) {
    for (const [type, count] of Object.entries(data.events)) {
      const event = events.get(type) ?? { type, count: 0, matches: 0 };
      events.set(type, { type, count: event.count + count, matches: event.matches + 1 });
    }
  }
  return [...events.values()].sort((a, b) => b.count - a.count || (a.type < b.type ? -1 : 1));
}

function summarizeTimeline(
  metric: MetricInfo,
  matches: readonly Finished[],
  places: readonly number[],
  kinds: readonly number[],
): Summary['timelines'] {
  if (metric.kind !== 'number' || metric.timeline !== true) return [];
  const points = Array.from({ length: POINTS }, (_item, point) => point);
  const valuesAt = ({ data }: Finished, point: number) =>
    valuesOf(data, metric.id)?.timeline?.[point] ?? [];
  const curve = (belongs: (match: Finished, seat: number) => boolean): Group => {
    const sorted = points.map((point) =>
      matches
        .flatMap((match) =>
          valuesAt(match, point).filter(
            (value, seat): value is number => value !== null && belongs(match, seat),
          ),
        )
        .sort((a, b) => a - b),
    );
    const each = (numberOf: (values: readonly number[]) => number) =>
      sorted.map((values) => (values.length === 0 ? null : numberOf(values)));
    return {
      mean: each(meanOf),
      low: each((values) => percentile(values, 0.25)),
      high: each((values) => percentile(values, 0.75)),
    };
  };

  const { best } = metric;
  const leaderWins = points.map((point) => {
    if (best === undefined) return null;
    const leaders = matches.flatMap((match) => {
      if (!match.won.includes(true)) return [];
      const values = valuesAt(match, point).map((value) =>
        value === null ? -Infinity : best === 'highest' ? value : -value,
      );
      const top = Math.max(...values);
      // Two players in front, as at the start of most games, say nothing about the winner.
      if (values.filter((value) => value === top).length !== 1) return [];
      return [match.won[values.indexOf(top)] === true];
    });
    return leaders.length === 0
      ? null
      : { matches: leaders.length, rate: leaders.filter(Boolean).length / leaders.length };
  });
  const perPlayer = metric.per === 'player';
  return [
    {
      metric: metric.id,
      all: curve(() => true),
      seats: perPlayer ? places.map((place) => curve((_match, seat) => seat === place)) : [],
      bots: perPlayer ? kinds.map((place) => curve((m, seat) => m.entries[seat] === place)) : [],
      leaderWins: best === undefined ? null : leaderWins,
    },
  ];
}
