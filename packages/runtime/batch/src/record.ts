import {
  checkSize,
  failureOf,
  gameOf,
  savedMatchSchema,
  type BundleModules,
  type ExecutionLimits,
  type StepFailure,
} from '@boardgame-studio/runtime-sandbox';
import {
  createSession,
  getEntryEvents,
  getPlayerUpdate,
  getViewers,
  MoveLog,
  replayMatch,
  restoreSession,
  SightFinder,
  withoutUndone,
  type EventSight,
  type MoveLogEntry,
  type ReplayDifference,
  type SavedMatch,
} from '@boardgame-studio/core-engine';
import {
  findBots,
  PlatformError,
  SPECTATOR_ID,
  z,
  type DescribeEvent,
  type GameResult,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { planMatch, playersOf, type Experiment } from './experiment.js';
import { experimentSchema, invalid, movesSchema, toExperiment } from './play.js';
import { replayBatchMatch, type MatchMove } from './run-batch.js';

/** The version of this contract. A sandbox refuses a request of another version. */
export const RECORD_CONTRACT_VERSION = 2;

/** The match that a sandbox plays again. */
export const recordedMatchSchema = z.union([
  /** A match of an experiment, which is played again. See `replayBatchMatch` for `maxCommands`. */
  z.strictObject({
    experiment: experimentSchema,
    index: z.int().min(0),
    /** The moves that a host kept (`moveBytes`). With them, no bot runs. */
    moves: movesSchema.optional(),
  }),
  /** A match that a host kept. */
  z.strictObject({ savedMatch: savedMatchSchema }),
]);

const recordRequestSchema = z.strictObject({
  contractVersion: z.literal(RECORD_CONTRACT_VERSION),
  kind: z.literal('record'),
  match: recordedMatchSchema,
  /** The names of the players, for the log. The default is their IDs. */
  names: z.record(z.string(), z.string().max(100)).optional(),
  /**
   * Gives only so many of the last revisions, and what each player can do now. It is for a match that
   * goes on: a page shows it after every move.
   */
  last: z.int().min(1).optional(),
});

/** Asks a sandbox for a match with everything in it, to watch it again or to look into it. */
export type RecordRequest = z.infer<typeof recordRequestSchema>;

/** The match at one revision. It contains all secrets, so a host chooses what a person may see. */
export interface RecordedStep {
  readonly state: unknown;
  readonly activePlayers: readonly PlayerId[];
  readonly result: GameResult | null;
  /**
   * What each player saw, and which events they received. A game that can have spectators also has
   * `SPECTATOR_ID` here.
   */
  readonly seen: Readonly<
    Record<PlayerId, { readonly view: unknown; readonly events: readonly unknown[] }>
  >;
}

/** A whole match as plain data, so that a page can go through it without the rules. */
export interface Recording {
  /** The match with its players, its seed, its options and its history. */
  readonly saved: SavedMatch;
  /** The revision of `steps[0]`. It is 0 unless the request asks only for the last ones. */
  readonly first: number;
  /** The match at each revision. What led to one of them is in the history, one place before. */
  readonly steps: readonly RecordedStep[];
  /** Who can see each event: one list for each entry of the history. */
  readonly sights: readonly (readonly EventSight[])[];
  /** The moves as each viewer may read them, in the words of the game. */
  readonly log: Readonly<Record<PlayerId, readonly MoveLogEntry[]>>;
  /** What the game lists for each player at the last revision. Only with `last`. */
  readonly actions: Readonly<Record<PlayerId, readonly unknown[]>>;
  /** Reasons why it may differ from the match that was played. */
  readonly warnings: readonly string[];
  /** The first place where the rules went another way, or `null`. The steps end there. */
  readonly difference: ReplayDifference | null;
}

export type RecordOutcome =
  | { readonly ok: true; readonly recording: Recording }
  | { readonly ok: false; readonly failure: StepFailure };

/** Records a whole match. It runs game code, so it belongs inside the sandbox only. */
export async function recordInSandbox(
  modules: BundleModules,
  input: unknown,
): Promise<RecordOutcome> {
  try {
    const parsed = recordRequestSchema.safeParse(input);
    if (!parsed.success) {
      const message = 'The request to record a match does not fit the contract.';
      throw new PlatformError('INVALID_ARGUMENT', message);
    }
    const { match, names = {}, last } = parsed.data;
    const game = gameOf(modules);
    const { saved: played, refusedAt } = await saveOf(modules, match);
    // To watch a match again, only the moves that count matter.
    const saved = last === undefined ? withoutUndone(played as SavedMatch) : played;
    const { steps, warnings, difference } = replayMatch(game, saved);
    const kept = saved as SavedMatch;
    const { players } = kept;
    const viewers = getViewers(game, players);
    const first = last === undefined ? 0 : Math.max(0, steps.length - last);
    const recorded = steps.slice(first).map(({ entry, ...step }, at): RecordedStep => {
      const moment = { ...step, revision: first + at, events: getEntryEvents(entry) };
      const seen = viewers.map((id) => {
        const { view, events } = getPlayerUpdate(game, moment, id, { canAct: false });
        return [id, { view, events }] as const;
      });
      return { ...step, seen: Object.fromEntries(seen) };
    });
    // The rules could not calculate what follows a difference, so they cannot say who sees it either.
    const history = steps.flatMap(({ entry }) => (entry ? [entry] : []));
    const { describeEvent } = modules.rules;
    const describe = typeof describeEvent === 'function' ? (describeEvent as DescribeEvent) : null;
    const log = new MoveLog(game, describe, names);
    const recording: Recording = {
      saved: kept,
      first,
      steps: recorded,
      sights: new SightFinder(game, players).find(history),
      log: Object.fromEntries(viewers.map((id) => [id, log.write(history, id)])),
      actions: last === undefined ? {} : listActions(game, kept),
      warnings,
      difference:
        difference ??
        (refusedAt === null
          ? null
          : { revision: refusedAt, path: 'command', expected: 'accepted', actual: 'refused' }),
    };
    return { ok: true, recording };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

/** The match as it was saved, or as it was played in an experiment. It runs game code. */
export async function saveOf(
  modules: BundleModules,
  match: z.infer<typeof recordedMatchSchema>,
): Promise<{
  readonly saved: unknown;
  /** The revision of a kept move that the rules refuse now. */
  readonly refusedAt: number | null;
}> {
  if ('savedMatch' in match) return { saved: match.savedMatch, refusedAt: null };
  const game = gameOf(modules);
  const experiment = toExperiment(match.experiment);
  if (match.moves !== undefined) return playMoves(game, experiment, match.index, match.moves);
  const bots = findBots(modules.bots ?? { default: [] });
  const session = await replayBatchMatch({ game, bots }, experiment, match.index);
  return { saved: session.save(), refusedAt: null };
}

/** The players of a match, without its game. */
export const matchPlayers = (match: z.infer<typeof recordedMatchSchema>): readonly string[] =>
  'savedMatch' in match
    ? match.savedMatch.players
    : planMatch(toExperiment(match.experiment), match.index).seats.map(({ playerId }) => playerId);

function listActions(game: ReturnType<typeof gameOf>, saved: SavedMatch): Recording['actions'] {
  const session = restoreSession(game, saved);
  return Object.fromEntries(saved.players.map((id) => [id, [...session.getAvailableActions(id)]]));
}

/** Plays the kept moves of a match. The seed of the experiment gives everything else. */
function playMoves(
  game: ReturnType<typeof gameOf>,
  experiment: Experiment,
  index: number,
  moves: readonly MatchMove[],
): { saved: unknown; refusedAt: number | null } {
  const { seed, seats } = planMatch(experiment, index);
  const players = playersOf(seats);
  const session = createSession(game, { players, seed, options: experiment.options });
  for (const [seat, command] of moves) {
    const result = session.submit(players[seat] ?? '', command);
    if (!result.ok) return { saved: session.save(), refusedAt: session.revision + 1 };
  }
  return { saved: session.save(), refusedAt: null };
}

const revision = z.int().min(0);
const player = z.string().min(1).max(100);

const recordingSchema = z.strictObject({
  saved: z.looseObject({
    players: z.array(player).min(1),
    seed: z.string(),
    history: z.array(
      z.discriminatedUnion('kind', [
        z.looseObject({
          kind: z.literal('command'),
          revision,
          playerId: player,
          events: z.array(z.unknown()),
        }),
        z.looseObject({
          kind: z.literal('timeout'),
          revision,
          limitId: z.string(),
          events: z.array(z.unknown()),
        }),
        z.looseObject({ kind: z.literal('undo'), revision, to: revision }),
      ]),
    ),
  }),
  first: revision,
  steps: z
    .array(
      z.strictObject({
        state: z.unknown(),
        activePlayers: z.array(player),
        result: z.looseObject({ winners: z.array(player) }).nullable(),
        seen: z.record(player, z.strictObject({ view: z.unknown(), events: z.array(z.unknown()) })),
      }),
    )
    .min(1),
  sights: z.array(z.array(z.strictObject({ all: z.array(player), partly: z.array(player) }))),
  log: z.record(
    player,
    z.array(z.strictObject({ revision, player: player.nullable(), lines: z.array(z.string()) })),
  ),
  actions: z.record(player, z.array(z.unknown())),
  warnings: z.array(z.string()),
  difference: z
    .strictObject({ revision, path: z.string(), expected: z.unknown(), actual: z.unknown() })
    .nullable(),
});

/**
 * What the trusted side checks before it shows a recording: its size and shape, that it is of the
 * players of the request, and that every step has the view of each of them. It runs no game code.
 * `raw` is the recording that the sandbox gave.
 */
export function checkRecording(
  { match, last }: RecordRequest,
  raw: unknown,
  limits: ExecutionLimits,
): RecordOutcome {
  const tooLarge = checkSize(raw, limits);
  if (tooLarge !== null) return tooLarge;
  const parsed = recordingSchema.safeParse(raw);
  if (!parsed.success) {
    return invalid(`The recording does not fit the contract: ${z.prettifyError(parsed.error)}`);
  }
  const { data } = parsed;
  const players = matchPlayers(match);
  const same = (ids: readonly string[]) =>
    ids.length === players.length && players.every((id) => ids.includes(id));
  const { saved, first, steps, sights, log } = data;
  if (!same(saved.players)) return invalid('The recording has other players.');
  for (const [at, entry] of saved.history.entries()) {
    if (entry.revision !== at + 1) return invalid(`Revision ${String(at + 1)} is missing.`);
  }
  if (last === undefined && first !== 0) {
    return invalid(`The recording starts only from revision ${String(first)}.`);
  }
  const end = first + steps.length - 1;
  if (end > saved.history.length || sights.length !== end) {
    return invalid('The recording has other revisions than its match.');
  }
  const watched = SPECTATOR_ID in log;
  const isForAll = (record: Readonly<Record<string, unknown>>) =>
    same(Object.keys(record).filter((id) => id !== SPECTATOR_ID)) &&
    SPECTATOR_ID in record === watched;
  if (!isForAll(log)) return invalid('The recording does not have the log of each player.');
  for (const [at, { seen }] of steps.entries()) {
    if (!isForAll(seen)) {
      return invalid(`Revision ${String(first + at)} does not have the view of each player.`);
    }
  }
  return { ok: true, recording: data as unknown as Recording };
}
