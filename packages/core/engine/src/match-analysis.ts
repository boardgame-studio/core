import {
  describeGameMetrics,
  measureMetric,
  z,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameMetric,
  type MetricValue,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { getEntryEvents } from './history.js';
import { countActions } from './match-report.js';
import type { ReplayStep } from './replay.js';

const analysisRowSchema = z.object({
  /** `turns`, `commands` and `choices` exist for every game. The IDs of the others start with `game.`. */
  id: z.string(),
  name: z.string(),
  description: z.string(),
  kind: z.enum(['number', 'flag', 'word']),
  perPlayer: z.boolean(),
  /** Whether the game follows the number through the match. */
  timeline: z.boolean(),
  /** Which number is good for a player. */
  best: z.enum(['highest', 'lowest']).nullable(),
  /** For each revision from 0, one value, or one for each seat. It is empty after a problem. */
  values: z.array(z.array(z.union([z.number(), z.boolean(), z.string()]).nullable())),
  /** Why the metric broke. */
  problem: z.string().nullable(),
});
export const matchAnalysisSchema = z.object({
  rows: z.array(analysisRowSchema),
  /** Why the metrics of the game could not be loaded. The other rows are there. */
  problem: z.string().nullable(),
});

/**
 * The numbers of one match at each of its revisions. It can hold values from hidden information, so
 * it is only for the designer of the game.
 */
export type MatchAnalysis = z.infer<typeof matchAnalysisSchema>;
export type AnalysisRow = MatchAnalysis['rows'][number];

/** The rows that `analyzeSteps` makes for every game. */
export const ANALYSIS_ROWS = ['turns', 'commands', 'choices'] as const;

const EVERY_GAME = {
  turns: {
    name: 'Turns',
    description: 'The turns so far. A turn is a row of moves of one player.',
    perPlayer: false,
  },
  commands: {
    name: 'Moves',
    description: 'The moves of a player so far, without those that were undone.',
    perPlayer: true,
  },
  choices: {
    name: 'Choices',
    description: 'How many moves a player can choose from now, for games that list them.',
    perPlayer: true,
  },
} as const;

/**
 * Measures a match at each revision of its replay, and yields after each one, so that a page can do
 * something else in between. After an undo, a revision has the numbers of the one that it went back to.
 */
export function* analyzeSteps<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  players: readonly PlayerId[],
  steps: readonly ReplayStep<State, Command, Event>[],
  metrics: readonly GameMetric<State, Event>[] = [],
): Generator<undefined, MatchAnalysis, undefined> {
  const turns: number[] = [];
  const moves: number[][] = [];
  const choices: (number | null)[][] = [];
  const measured = metrics.map((metric) => ({
    metric,
    values: [] as MetricValue[][],
    problem: null as string | null,
  }));
  /** Those that led to the current revision, and how many they were at each one. */
  const events: Event[] = [];
  const counts: number[] = [];
  /** Who made the last move at each revision. */
  const movers: (PlayerId | null)[] = [];

  for (const [revision, { entry, state, activePlayers }] of steps.entries()) {
    const from = entry?.kind === 'undo' ? entry.to : revision - 1;
    const mover = movers[from] ?? null;
    if (entry?.kind === 'undo') {
      events.length = counts[from] ?? 0;
      turns.push(turns[from] ?? 0);
      moves.push(moves[from] ?? []);
      choices.push(choices[from] ?? []);
      movers.push(mover);
      for (const { values } of measured) values.push(values[from] ?? []);
    } else {
      events.push(...getEntryEvents(entry));
      const actor = entry?.kind === 'command' ? entry.playerId : null;
      turns.push((turns[from] ?? 0) + (actor !== null && actor !== mover ? 1 : 0));
      const before = moves[from];
      moves.push(players.map((id, seat) => (before?.[seat] ?? 0) + (id === actor ? 1 : 0)));
      movers.push(actor ?? mover);
      choices.push(
        players.map((id) =>
          activePlayers.includes(id) ? countActions(game, state, id) || null : null,
        ),
      );
      const context = { state, players, events: events.slice() };
      for (const row of measured) {
        if (row.problem !== null) continue;
        try {
          row.values.push(measureMetric(row.metric, context));
        } catch (error) {
          row.problem = error instanceof Error ? error.message : String(error);
        }
      }
    }
    counts.push(events.length);
    yield;
  }

  const common = { turns: turns.map((count) => [count]), commands: moves, choices };
  const described = describeGameMetrics(metrics);
  return {
    rows: [
      ...ANALYSIS_ROWS.map((id): AnalysisRow => ({
        id,
        ...EVERY_GAME[id],
        kind: 'number',
        timeline: false,
        best: null,
        values: common[id],
        problem: null,
      })),
      ...described.flatMap((about, index): AnalysisRow[] => {
        const row = measured[index];
        if (!row) return [];
        const { id, name, description, kind, perPlayer, timeline, best } = about;
        return [
          {
            ...{ id: `game.${id}`, name, description },
            kind: kind ?? 'number',
            perPlayer: perPlayer === true,
            timeline: timeline === true,
            best: best ?? null,
            values: row.problem === null ? row.values : [],
            problem: row.problem,
          },
        ];
      }),
    ],
    problem: null,
  };
}

/** `analyzeSteps` in one go. */
export function runAnalysis(steps: ReturnType<typeof analyzeSteps>): MatchAnalysis {
  for (;;) {
    const next = steps.next();
    if (next.done === true) return next.value;
  }
}
