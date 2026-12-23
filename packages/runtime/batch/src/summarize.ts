import type { GameMetric } from '@boardgame-studio/sdk';
import {
  REPORT_PARTS as PARTS,
  REPORT_POINTS as POINTS,
  type MatchReport,
} from '@boardgame-studio/core-engine';
import type { Experiment } from './experiment.js';
import { gameMetricId } from './metrics.js';
import type { Group, Summary, Wins } from './format.js';
import type { MatchRecord } from './run-batch.js';
import { binsFor, distributionOf, meanOf, percentile, shareRange } from './statistics.js';

/** A finished match, with everything by seat. */
interface Finished {
  readonly data: MatchReport;
  /** The bot in each seat, as its place in `Experiment.bots`. */
  readonly entries: readonly number[];
  readonly won: readonly boolean[];
  readonly scores: readonly (number | null)[];
}

/** Turns the records of an experiment into its numbers. The order of the records has no effect. */
export function summarize(
  { bots }: Experiment,
  metrics: readonly GameMetric<never, never>[],
  records: readonly MatchRecord[],
): Summary {
  // Adding in another order could change the last digit of a sum.
  const ordered = [...records].sort((a, b) => a.index - b.index);
  const matches = ordered.flatMap(({ seats, report }): Finished[] =>
    report?.ending !== 'finished'
      ? []
      : [
          {
            data: report,
            entries: seats.map(({ entry }) => entry),
            won: seats.map((_seat, seat) => report.winners?.includes(seat) === true),
            scores: seats.map((_seat, seat) => report.scores?.[seat] ?? null),
          },
        ],
  );
  const places = bots.map((_bot, place) => place);
  const failures: Record<string, number> = {};
  for (const { failure } of ordered) {
    if (failure) failures[failure.code] = (failures[failure.code] ?? 0) + 1;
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
  const spread = (metric: string, valuesOf: (match: Finished) => readonly (number | null)[]) => {
    const found = matches.map((match) => ({ match, values: valuesOf(match) }));
    const perPlayer = found.some(({ values }) => values.length > 1);
    const pick = (belongs: (match: Finished, seat: number) => boolean) =>
      found.flatMap(({ match, values }) =>
        values.filter((value, seat): value is number => value !== null && belongs(match, seat)),
      );
    const all = pick(() => true);
    if (all.length === 0) return [];
    const bins = binsFor(all);
    const groups = (belongs: (match: Finished, seat: number, place: number) => boolean) =>
      perPlayer
        ? places.map((place) =>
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
        seats: groups((_match, seat, place) => seat === place),
        bots: groups((match, seat, place) => match.entries[seat] === place),
      },
    ];
  };
  const single = (metric: string, valueOf: (match: Finished) => number | null) =>
    spread(metric, (match) => [valueOf(match)]);

  return {
    matches: ordered.length,
    endings: {
      won: matches.filter(({ won }) => won.includes(true)).length,
      withoutWinner: matches.filter(({ won }) => !won.includes(true)).length,
      unfinished: ordered.filter(({ result, failure }) => result === null && failure === null)
        .length,
      failed: ordered.filter(({ failure }) => failure !== null).length,
    },
    failures,
    seats: places.map((place) => winsWhere((_match, seat) => seat === place)),
    bots: places.map((place) => winsWhere((match, seat) => match.entries[seat] === place)),
    botsBySeat: places.map((entry) =>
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
      ...metrics.flatMap(({ id, kind = 'number' }) =>
        kind === 'number'
          ? spread(
              gameMetricId(id),
              ({ data }) => (data.metrics[id]?.values ?? []) as (number | null)[],
            )
          : [],
      ),
    ],
    words: metrics.flatMap((metric) => summarizeWords(metric, matches, places)),
    problems: summarizeProblems(ordered),
    actions: summarizeActions(matches, places),
    choicesByPart: Array.from({ length: PARTS }, (_item, part) => {
      const counts = matches.map(({ data }) => data.choices[part]);
      const decisions = counts.reduce((sum, count) => sum + (count?.decisions ?? 0), 0);
      const choices = counts.reduce((sum, count) => sum + (count?.choices ?? 0), 0);
      return decisions === 0 ? null : choices / decisions;
    }),
    events: summarizeEvents(matches),
    timelines: metrics.flatMap((metric) => summarizeTimeline(metric, matches, places)),
  };
}

function winsOf(wins: number, played: number): Wins {
  const [low, high] = shareRange(wins, played);
  return { played, wins, rate: played === 0 ? 0 : wins / played, low, high };
}

function summarizeWords(
  metric: GameMetric<never, never>,
  matches: readonly Finished[],
  places: readonly number[],
): Summary['words'] {
  const { id, kind, perPlayer } = metric;
  if (kind !== 'flag' && kind !== 'word') return [];
  const found = matches.flatMap(({ data, won, entries }) =>
    (data.metrics[id]?.values ?? []).flatMap((value, seat) =>
      value === null ? [] : [{ value, seat, entry: entries[seat], won: won[seat] === true }],
    ),
  );
  if (found.length === 0) return [];
  const words: readonly (readonly [word: string, value: string | boolean])[] =
    kind === 'word'
      ? metric.words.map((word) => [word, word])
      : [
          ['Yes', true],
          ['No', false],
        ];
  return [
    {
      metric: gameMetricId(id),
      rows: words.map(([word, value]) => {
        const own = found.filter((item) => item.value === value);
        const by = (belongs: (item: (typeof own)[number], place: number) => boolean) =>
          perPlayer === true
            ? places.map((place) => own.filter((item) => belongs(item, place)).length)
            : [];
        return {
          word,
          count: own.length,
          share: own.length / found.length,
          seats: by(({ seat }, place) => seat === place),
          bots: by(({ entry }, place) => entry === place),
          wins: perPlayer === true ? winsOf(own.filter(({ won }) => won).length, own.length) : null,
        };
      }),
    },
  ];
}

function summarizeProblems(records: readonly MatchRecord[]): Summary['problems'] {
  const problems = new Map<string, Summary['problems'][number]>();
  for (const { report } of records) {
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
): Summary['actions'] {
  const types = new Set(matches.flatMap(({ data }) => data.actions.map(({ type }) => type)));
  const totals = { all: 0, winners: 0, others: 0 };
  const rows = [...types].sort().map((type) => {
    const row = {
      type,
      count: 0,
      matches: 0,
      seats: places.map(() => 0),
      bots: places.map(() => 0),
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
  metric: GameMetric<never, never>,
  matches: readonly Finished[],
  places: readonly number[],
): Summary['timelines'] {
  if (metric.kind === 'flag' || metric.kind === 'word' || !metric.timeline) return [];
  const points = Array.from({ length: POINTS }, (_item, point) => point);
  const valuesAt = ({ data }: Finished, point: number) =>
    data.metrics[metric.id]?.timeline?.[point] ?? [];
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

  const best = metric.perPlayer === true ? metric.best : undefined;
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
  const perPlayer = metric.perPlayer === true;
  return [
    {
      metric: gameMetricId(metric.id),
      all: curve(() => true),
      seats: perPlayer ? places.map((place) => curve((_match, seat) => seat === place)) : [],
      bots: perPlayer ? places.map((place) => curve((m, seat) => m.entries[seat] === place)) : [],
      leaderWins: best === undefined ? null : leaderWins,
    },
  ];
}
