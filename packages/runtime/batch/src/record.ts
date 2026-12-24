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
  replayMatch,
  type HistoryEntry,
} from '@boardgame-studio/core-engine';
import {
  findBots,
  PlatformError,
  SPECTATOR_ID,
  z,
  type GameResult,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { planMatch, playersOf, type Experiment } from './experiment.js';
import { experimentSchema, invalid, movesSchema, toExperiment } from './play.js';
import { replayBatchMatch, type MatchMove } from './run-batch.js';

/** The version of this contract. A sandbox refuses a request of another version. */
export const RECORD_CONTRACT_VERSION = 1;

const recordRequestSchema = z.strictObject({
  contractVersion: z.literal(RECORD_CONTRACT_VERSION),
  kind: z.literal('record'),
  match: z.union([
    /** A match of an experiment, which is played again. See `replayBatchMatch` for `maxCommands`. */
    z.strictObject({
      experiment: experimentSchema,
      index: z.int().min(0),
      /** The moves that a host kept (`moveBytes`). With them, no bot runs. */
      moves: movesSchema.optional(),
    }),
    /** A match that a host kept. */
    z.strictObject({ savedMatch: savedMatchSchema }),
  ]),
});

/** Asks a sandbox for a whole match, to watch it again. */
export type RecordRequest = z.infer<typeof recordRequestSchema>;

/** The match at one revision. It contains all secrets, so a host chooses what a person may see. */
export interface RecordedStep {
  readonly state: unknown;
  readonly activePlayers: readonly PlayerId[];
  readonly result: GameResult | null;
  /** What led to this revision. It is `null` at the start of the match. */
  readonly entry: HistoryEntry<unknown, unknown> | null;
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
  readonly players: readonly PlayerId[];
  readonly seed: string;
  /** The match at each revision, so `steps[0]` is the start. */
  readonly steps: readonly RecordedStep[];
  /** Reasons why it may differ from the match that was played. */
  readonly warnings: readonly string[];
  /** The first revision where the rules went another way, or `null`. The steps end there. */
  readonly differsAt: number | null;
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
    const { match } = parsed.data;
    const game = gameOf(modules);
    let saved: unknown;
    /** The revision of a kept move that the rules refuse now. */
    let refusedAt: number | null = null;
    if ('savedMatch' in match) saved = match.savedMatch;
    else if (match.moves !== undefined) {
      const rebuilt = playMoves(game, toExperiment(match.experiment), match.index, match.moves);
      ({ saved, refusedAt } = rebuilt);
    } else {
      const bots = findBots(modules.bots ?? { default: [] });
      const session = await replayBatchMatch(
        { game, bots },
        toExperiment(match.experiment),
        match.index,
      );
      saved = session.save();
    }
    const { players, seed } = saved as { players: PlayerId[]; seed: string };
    const { steps, warnings, difference } = replayMatch(game, saved);
    const recorded = steps.map((step, revision): RecordedStep => {
      const moment = { ...step, revision, events: getEntryEvents(step.entry) };
      const seen = getViewers(game, players).map((id) => {
        const { view, events } = getPlayerUpdate(game, moment, id, { canAct: false });
        return [id, { view, events }] as const;
      });
      return { ...step, seen: Object.fromEntries(seen) };
    });
    const differsAt = difference?.revision ?? refusedAt;
    return { ok: true, recording: { players, seed, steps: recorded, warnings, differsAt } };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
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
  players: z.array(player).min(1),
  seed: z.string(),
  steps: z
    .array(
      z.strictObject({
        state: z.unknown(),
        activePlayers: z.array(player),
        result: z.looseObject({ winners: z.array(player) }).nullable(),
        entry: z
          .discriminatedUnion('kind', [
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
          ])
          .nullable(),
        seen: z.record(player, z.strictObject({ view: z.unknown(), events: z.array(z.unknown()) })),
      }),
    )
    .min(1),
  warnings: z.array(z.string()),
  differsAt: revision.nullable(),
});

/**
 * What the trusted side checks before it shows a recording: its size and shape, that it is of the
 * players of the request, and that every step has the view of each of them. It runs no game code.
 * `raw` is the recording that the sandbox gave.
 */
export function checkRecording(
  { match }: RecordRequest,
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
  const players =
    'savedMatch' in match
      ? match.savedMatch.players
      : planMatch(toExperiment(match.experiment), match.index).seats.map(
          ({ playerId }) => playerId,
        );
  const same = (ids: readonly string[]) =>
    ids.length === players.length && players.every((id) => ids.includes(id));
  if (!same(data.players)) return invalid('The recording has other players.');
  const watched = SPECTATOR_ID in (data.steps[0]?.seen ?? {});
  for (const [at, { entry, seen }] of data.steps.entries()) {
    if ((entry?.revision ?? 0) !== at) return invalid(`Revision ${String(at)} is missing.`);
    const seats = Object.keys(seen).filter((id) => id !== SPECTATOR_ID);
    if (!same(seats) || SPECTATOR_ID in seen !== watched) {
      return invalid(`Revision ${String(at)} does not have the view of each player.`);
    }
  }
  return { ok: true, recording: data as Recording };
}
