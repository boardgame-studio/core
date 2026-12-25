import {
  TUTORIAL_LIMITS,
  z,
  type JsonValue,
  type PlayerId,
  type TimeLimit,
} from '@boardgame-studio/sdk';
import type { PlayerUpdate, SavedMatch } from '@boardgame-studio/core-engine';

/**
 * The version of this contract. A provider refuses a request of another version. Version 2 says
 * `bots` where version 1 said `agents`.
 */
export const SANDBOX_CONTRACT_VERSION = 2;

const playerId = z.string().min(1).max(100);
const revision = z.int().min(0);
/** A time limit of the game, as `getTimeLimit` gives it (see the SDK's `TimeLimit`). */
const timeLimit = z.strictObject({
  id: z.string(),
  seconds: z.int().min(1).max(2_000_000),
});

/** The seats that server bots play, each with the ID of its bot. */
export const botSeats = z.record(playerId, z.string().min(1).max(100));
const names = z.record(playerId, z.string().max(100));

const base = {
  contractVersion: z.literal(SANDBOX_CONTRACT_VERSION),
  bots: botSeats,
  names: names.optional(),
  /** Plays the tutorial of the game. Every step of such a match says so. */
  tutorial: z.literal(true).optional(),
};

/**
 * The saved match is checked by `core-engine` inside the sandbox. The contract only says that it is
 * an object, so that the trusted side need not run the engine to send it.
 */
const savedMatchShape = z.looseObject({ format: z.string(), revision });
export const savedMatch = z.custom<SavedMatch>(
  (value) => savedMatchShape.safeParse(value).success,
  {
    error: 'Expected a saved match.',
  },
);

export const stepRequestSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    ...base,
    kind: z.literal('start'),
    setup: z.strictObject({
      players: z.array(playerId).min(1),
      seed: z.string().min(1).max(200),
      options: z.unknown().optional(),
      allowUndo: z.boolean().optional(),
    }),
  }),
  z.strictObject({
    ...base,
    kind: z.literal('command'),
    savedMatch,
    playerId,
    command: z.unknown(),
    commandId: z.string().min(1).max(100),
    expectedRevision: revision,
  }),
  z.strictObject({ ...base, kind: z.literal('timeout'), savedMatch, limitId: z.string().min(1) }),
  /**
   * Lets server bots move on, after a step that reached `maxBotMoves`. With `fallback`, one
   * random legal move is played for the bot whose turn it is, and no bot's code runs: for an
   * bot that crashed, took too long or chose an illegal move.
   */
  z.strictObject({
    ...base,
    kind: z.literal('continue'),
    savedMatch,
    fallback: z.literal(true).optional(),
  }),
  /**
   * Takes back the last `steps` commands and timeouts (one by default), in a match that started
   * with `allowUndo`. Server bots do not move after it, or they would play the same move again;
   * a `continue` step lets them.
   */
  z.strictObject({
    ...base,
    kind: z.literal('undo'),
    savedMatch,
    steps: z.int().min(1).max(10_000).optional(),
  }),
]);

/** One step for the sandbox to run. The trusted side builds it; game code never sees another. */
export type StepRequest = z.infer<typeof stepRequestSchema>;

const update = z.strictObject({
  type: z.literal('update'),
  playerId,
  revision,
  view: z.unknown(),
  actions: z.array(z.unknown()),
  events: z.array(z.unknown()),
  activePlayers: z.array(playerId),
  result: z.unknown(),
  names,
  remainingMs: z.null(),
  commandId: z.string().nullable(),
  /** What the player reads now, only in a tutorial. */
  lesson: z
    .strictObject({
      step: z.int().min(1),
      steps: z.int().min(1).max(TUTORIAL_LIMITS.steps),
      title: z.string().max(TUTORIAL_LIMITS.title),
      text: z.string().max(TUTORIAL_LIMITS.text),
      hints: z.record(z.string(), z.string().max(TUTORIAL_LIMITS.text)).optional(),
      isOver: z.boolean(),
    })
    .optional(),
});

const historyEntry = z.looseObject({
  kind: z.enum(['command', 'timeout', 'undo']),
  revision,
  events: z.array(z.unknown()).optional(),
});

const savedMatchResult = z.looseObject({
  format: z.literal('boardgame-studio/match'),
  formatVersion: z.literal(1),
  game: z.looseObject({ id: z.string(), version: z.int() }),
  players: z.array(playerId),
  revision,
  history: z.array(historyEntry),
});

export const stepResultSchema = z.discriminatedUnion('outcome', [
  z.strictObject({
    contractVersion: z.literal(SANDBOX_CONTRACT_VERSION),
    outcome: z.literal('committed'),
    savedMatch: savedMatchResult,
    /** Each revision that the step made, in order, with one update for each player. */
    revisions: z
      .array(
        z.strictObject({
          revision,
          timeLimit: timeLimit.nullable(),
          updates: z.array(update),
          spectator: update.optional(),
        }),
      )
      .min(1),
    botMoves: z.int().min(0),
  }),
  z.strictObject({
    contractVersion: z.literal(SANDBOX_CONTRACT_VERSION),
    outcome: z.literal('refused'),
    /** `rules` when the game refused the command, and `engine` when it never reached the game. */
    source: z.enum(['engine', 'rules']),
    /** The game's code, such as `NOT_ACTIVE`, or `DUPLICATE_COMMAND` and `STALE_REVISION`. */
    code: z.string().min(1).max(100),
    message: z.string().max(2_000),
    /** What the game gave with its refusal. */
    details: z.json().optional(),
    /** The revision that the match stays at; for a repeated command, the one it made. */
    revision,
  }),
]);

/** One revision that a step made, as each player receives it. */
export interface StepRevision {
  readonly revision: number;
  /**
   * The time limit that holds after this revision, or `null`. The host starts a timer for it and
   * sends a `timeout` step with its ID when the time is over, as `MatchTimer` does locally.
   */
  readonly timeLimit: TimeLimit | null;
  readonly updates: readonly PlayerUpdate<unknown, unknown, unknown>[];
  /** What spectators receive. It is missing when the game cannot have any. */
  readonly spectator?: PlayerUpdate<unknown, unknown, unknown>;
}

/** What the sandbox gives back for a step. Nothing in it is trusted until `checkStepResult` passes. */
export type StepResult =
  | {
      readonly contractVersion: typeof SANDBOX_CONTRACT_VERSION;
      readonly outcome: 'committed';
      readonly savedMatch: SavedMatch;
      readonly revisions: readonly StepRevision[];
      readonly botMoves: number;
    }
  | {
      readonly contractVersion: typeof SANDBOX_CONTRACT_VERSION;
      readonly outcome: 'refused';
      /** As in the engine's `CommandError`, so a host can send it on as the protocol's `Refusal`. */
      readonly source: 'engine' | 'rules';
      readonly code: string;
      readonly message: string;
      readonly details?: JsonValue;
      readonly revision: number;
    };

/** How a step can fail. Nothing is committed after any of them. */
export type FailureCode =
  /** The CPU deadline passed, and the sandbox was stopped. */
  | 'EXECUTION_TIMEOUT'
  /** A size, depth, event or bot limit was passed. */
  | 'EXECUTION_LIMIT'
  /** The game's code threw, or the bundle could not be loaded. */
  | 'EXECUTION_ERROR'
  /** The result does not have the shape of the contract, or does not follow from the request. */
  | 'INVALID_RESULT';

export interface StepFailure {
  readonly code: FailureCode;
  /** For the designer: what went wrong, without secrets of the match. */
  readonly message: string;
}

/** What a provider returns for a step. */
export type StepOutcome =
  | { readonly ok: true; readonly result: StepResult }
  | { readonly ok: false; readonly failure: StepFailure };

/** The seats of a request that server bots play. */
export const botSeatsOf = (request: StepRequest): ReadonlyMap<PlayerId, string> =>
  new Map(Object.entries(request.bots));
