import {
  findNonJson,
  measureMetric,
  PlatformError,
  z,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameMetric,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { getEntryEvents, getValidRevisions, type HistoryEntry } from './history.js';
import { replayMatch, type ReplayStep } from './replay.js';
import { ENGINE_VERSION, type SavedMatch } from './saved-match.js';

const FORMAT = 'boardgame-studio/match-report';
const FORMAT_VERSION = 1;

/** A match has another length each time, so its course is cut into this many equal parts. */
export const REPORT_PARTS = 10;
/** The points of a timeline: the start, the end, and every 5% between them. */
export const REPORT_POINTS = 21;

const count = z.int().min(0);
const milliseconds = z.number().min(0);
const value = z.union([z.number(), z.boolean(), z.string()]).nullable();

const matchReportSchema = z.object({
  format: z.literal(FORMAT),
  formatVersion: z.literal(FORMAT_VERSION),
  engineVersion: z.string(),
  game: z.object({ id: z.string(), version: z.int() }),
  /**
   * `finished` by the game, `failed` because something broke, `abandoned` by the players, or
   * `stopped` by the host, for example at a limit.
   */
  ending: z.enum(['finished', 'failed', 'abandoned', 'stopped']),
  /** Why the match broke. */
  failure: z.object({ code: z.string(), message: z.string() }).nullable(),
  /** The winning seats from 0, or `null` without a result. */
  winners: z.array(count).nullable(),
  scores: z.array(z.number().nullable()).nullable(),
  /** The accepted commands, without those that were undone. */
  commands: count,
  /** A turn is a row of commands of one player. */
  turns: count,
  /** The time limits of the game that ran out. */
  timeouts: count,
  /** How long the match took, or `null` when nobody measured it, as in a simulation. */
  duration: milliseconds.nullable(),
  /** In the order of the seats. */
  players: z.array(
    z.object({
      /** The ID of the bot, or `null` for a person. A report never says who the person is. */
      bot: z.string().nullable(),
      commands: count,
      /** The decisions for which the game listed the legal actions, and how many it listed. */
      decisions: count,
      choices: count,
      /** The decisions with a single legal action. */
      forced: count,
      /**
       * For each command of a person, the time since they could act. It includes the time away from
       * the game. `null` for a bot, or when nobody measured it.
       */
      thinking: z.array(milliseconds).nullable(),
    }),
  ),
  /** How often a seat used a type of command, in each part of the match. */
  actions: z.array(z.object({ type: z.string(), seat: count, parts: z.array(count) })),
  /** For each part of the match, the decisions with listed actions and how many were listed. */
  choices: z.array(z.object({ decisions: count, choices: count })),
  /** How often each type of event happened. */
  events: z.record(z.string(), count),
  /** What the game tracks, by the ID of the metric. */
  metrics: z.record(
    z.string(),
    z.object({
      version: z.int().min(1),
      /** One value, or one for each seat. */
      values: z.array(value),
      /** The same at each point of the match, for a metric with a timeline. */
      timeline: z.array(z.array(z.number().nullable())).optional(),
    }),
  ),
  /** Metrics that broke. The rest of the report is complete without them. */
  problems: z.array(z.object({ metric: z.string(), message: z.string() })),
});

/**
 * What one match says to a designer: how it ended, what players did, and what the game tracks. It
 * is plain data, and the same for a match of people and for a simulated one.
 */
export type MatchReport = z.infer<typeof matchReportSchema>;

/** What a host knows and the saved match does not. */
export interface MatchReportOptions<State, Event> {
  /** What the game tracks. */
  readonly metrics?: readonly GameMetric<State, Event>[];
  /** The ID of the bot of each player that is one. */
  readonly bots?: Readonly<Record<PlayerId, string>>;
  /** Why a match without a result is over. The default is `stopped`. */
  readonly ending?: 'abandoned' | 'stopped';
  /** Why the match broke. Its report then goes up to its last command. */
  readonly failure?: { readonly code: string; readonly message: string } | null;
  /** When each revision was made, in milliseconds, from the start of the match. */
  readonly times?: readonly (number | null)[];
}

/**
 * Makes the report of a match from its saved match, by playing it again. So a report can be made
 * when the match ends, and once more later, when the game tracks something new.
 *
 * Throws a `PlatformError` when the saved match does not belong to the game or cannot start.
 */
export function createMatchReport<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  saved: SavedMatch,
  {
    metrics = [],
    bots = {},
    ending = 'stopped',
    failure: given = null,
    times,
  }: MatchReportOptions<State, Event> = {},
): MatchReport {
  const { steps, difference } = replayMatch(game, saved);
  const failure =
    given ??
    (difference && {
      code: 'REPLAY_DIFFERS',
      message: `The match went another way when it was played again, at revision ${String(difference.revision)}. Rules must not use a clock, Math.random or anything else from outside.`,
    });
  const { players } = saved;
  const history = saved.history as readonly HistoryEntry<Command, Event>[];
  const path = getValidRevisions(history.slice(0, steps.length - 1)).flatMap(
    (revision): PathStep<State, Command, Event>[] => {
      const step = steps[revision];
      return step ? [{ ...step, at: times?.[revision] ?? null }] : [];
    },
  );

  const decisions = path.flatMap(({ entry }, index) => {
    const before = path[index - 1];
    return entry?.kind === 'command' && before
      ? [
          {
            ...entry,
            seat: players.indexOf(entry.playerId),
            listed: countActions(game, before.state, entry.playerId),
          },
        ]
      : [];
  });
  const partOf = (index: number) => Math.floor((index * REPORT_PARTS) / decisions.length);
  const actions = new Map<string, { type: string; seat: number; parts: number[] }>();
  const choices = Array.from({ length: REPORT_PARTS }, () => ({ decisions: 0, choices: 0 }));
  decisions.forEach(({ command: { type }, seat, listed }, index) => {
    const part = partOf(index);
    const key = JSON.stringify([type, seat]);
    const action = actions.get(key) ?? { type, seat, parts: Array<number>(REPORT_PARTS).fill(0) };
    action.parts[part] = (action.parts[part] ?? 0) + 1;
    actions.set(key, action);
    const total = choices[part];
    if (listed === 0 || !total) return;
    total.decisions += 1;
    total.choices += listed;
  });

  const events = path.flatMap(({ entry }) => getEntryEvents(entry));
  const eventCounts = new Map<string, number>();
  for (const { type } of events) eventCounts.set(type, (eventCounts.get(type) ?? 0) + 1);

  const last = path.at(-1);
  const result = failure ? null : (last?.result ?? null);
  const first = path[0]?.at ?? null;
  const end = last?.at ?? null;
  const thinking = first === null ? null : measureThinking(path, players);
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    engineVersion: ENGINE_VERSION,
    game: { id: game.id, version: game.version },
    ending: failure ? 'failed' : result ? 'finished' : ending,
    failure: failure && { code: failure.code, message: failure.message },
    winners: result && players.flatMap((id, seat) => (result.winners.includes(id) ? [seat] : [])),
    scores: result?.scores ? players.map((id) => result.scores?.[id] ?? null) : null,
    commands: decisions.length,
    turns: decisions.filter(({ seat }, index) => seat !== decisions[index - 1]?.seat).length,
    timeouts: path.filter(({ entry }) => entry?.kind === 'timeout').length,
    duration: first === null || end === null ? null : Math.max(0, end - first),
    players: players.map((id, seat) => {
      const own = decisions.filter((decision) => decision.seat === seat);
      const bot = bots[id] ?? null;
      return {
        bot,
        commands: own.length,
        decisions: own.filter(({ listed }) => listed > 0).length,
        choices: own.reduce((sum, { listed }) => sum + listed, 0),
        forced: own.filter(({ listed }) => listed === 1).length,
        thinking: bot === null ? (thinking?.get(id) ?? null) : null,
      };
    }),
    actions: [...actions.values()],
    choices,
    // Not an object literal with these keys: an event may be called `__proto__`.
    events: Object.fromEntries(eventCounts),
    ...measureAll(metrics, path, players),
  };
}

interface PathStep<State, Command, Event> extends ReplayStep<State, Command, Event> {
  readonly at: number | null;
}

/** The number of legal actions, or 0 when the game does not list them. */
export function countActions<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  state: State,
  playerId: PlayerId,
): number {
  if (!game.getAvailableActions) return 0;
  try {
    return game.getAvailableActions(game.getPlayerView(state, playerId), playerId).length;
  } catch {
    // The match may have broken here. That is in `failure`, and the rest still counts.
    return 0;
  }
}

function measureAll<State, Event extends GameEvent>(
  metrics: readonly GameMetric<State, Event>[],
  path: readonly PathStep<State, unknown, Event>[],
  players: readonly PlayerId[],
): Pick<MatchReport, 'metrics' | 'problems'> {
  const measured: MatchReport['metrics'] = {};
  const problems: MatchReport['problems'] = [];
  const all = path.flatMap(({ entry }) => getEntryEvents(entry));
  let read = 0;
  /** How many events had happened at each step. */
  const until = path.map(({ entry }) => (read += getEntryEvents(entry).length));
  const measure = (metric: GameMetric<State, Event>, at: number) => {
    const step = path[at];
    if (!step) return [];
    return measureMetric(metric, {
      state: step.state,
      players,
      events: all.slice(0, until[at]),
    });
  };
  const end = path.length - 1;
  for (const metric of metrics) {
    try {
      const values = measure(metric, end);
      const followed = metric.kind !== 'flag' && metric.kind !== 'word' && metric.timeline;
      measured[metric.id] = {
        version: metric.version ?? 1,
        values,
        ...(followed
          ? {
              timeline: Array.from(
                { length: REPORT_POINTS },
                (_item, point) =>
                  measure(metric, Math.round((point / (REPORT_POINTS - 1)) * end)) as (
                    number | null
                  )[],
              ),
            }
          : {}),
      };
    } catch (error) {
      problems.push({
        metric: metric.id,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }
  return { metrics: measured, problems };
}

/** For each player, the time from when they could act to each of their commands. */
function measureThinking(
  path: readonly PathStep<unknown, unknown, unknown>[],
  players: readonly PlayerId[],
): Map<PlayerId, number[]> {
  const found = new Map<PlayerId, number[]>(players.map((id) => [id, []]));
  let since = new Map<PlayerId, number | null>();
  for (const { at, entry, activePlayers } of path) {
    const actor = entry?.kind === 'command' ? entry.playerId : null;
    if (actor !== null) {
      const start = since.get(actor) ?? null;
      if (at !== null && start !== null) found.get(actor)?.push(Math.max(0, at - start));
    }
    const before = since;
    // A command leaves the clock of the others running. After a time limit everyone starts again.
    since = new Map(
      activePlayers.map((id) => [
        id,
        actor !== null && id !== actor && before.has(id) ? (before.get(id) ?? null) : at,
      ]),
    );
  }
  return found;
}

/** Checks a match report from a file or a database. Throws a `PlatformError` with the problem. */
export function parseMatchReport(data: unknown): MatchReport {
  const header = z.object({ format: z.literal(FORMAT), formatVersion: z.int() }).safeParse(data);
  if (!header.success) throw invalid('This is not a match report.');
  if (header.data.formatVersion !== FORMAT_VERSION) {
    throw new PlatformError(
      'INCOMPATIBLE_FORMAT',
      `This match report uses version ${header.data.formatVersion} of its format, but this version of Boardgame Studio reads version ${FORMAT_VERSION}.`,
    );
  }
  const problem = findNonJson(data);
  if (problem !== null) throw invalid(`The value at "${problem}" is not plain JSON data.`);
  const parsed = matchReportSchema.safeParse(data);
  if (!parsed.success) throw invalid(z.prettifyError(parsed.error));
  return parsed.data;
}

function invalid(problem: string): PlatformError {
  return new PlatformError('INVALID_REPORT', `The match report is not valid. ${problem}`);
}
