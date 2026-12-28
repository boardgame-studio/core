import { pieceColorSchema, z } from '@boardgame-studio/sdk';
import { matchAnalysisSchema, type SavedMatch } from '@boardgame-studio/core-engine';
import { CONTRACT_VERSION } from './contract.js';

// The messages between the Studio and the page that runs the game. See docs/decisions/projects.md.

const seatSchema = z.preprocess(
  renameAgent,
  z.object({
    name: z.string().trim().min(1).max(40),
    /** The ID of the bot in this seat, or `null` for a person. */
    bot: z.string().nullable(),
    /** The ID of a color of the game. Without it, the seat gets one that is free. */
    color: z.string().exactOptional(),
  }),
);
export type Seat = z.infer<typeof seatSchema>;

/** Saved matches and settings from before the word "bot" say `agent` for `bot`. */
function renameAgent(seat: unknown): unknown {
  if (typeof seat !== 'object' || seat === null || !('agent' in seat) || 'bot' in seat) return seat;
  const { agent: bot, ...rest } = seat;
  return { ...rest, bot };
}

/** Everything that decides how a match starts. The same settings always give the same start. */
export const matchSettingsSchema = z.object({
  seats: z.array(seatSchema).min(1).max(100),
  options: z.unknown(),
  seed: z.string().min(1).max(200),
  /** Whether the match teaches the game. The tutorial then decides the options. */
  tutorial: z.literal(true).exactOptional(),
});
export type MatchSettings = z.infer<typeof matchSettingsSchema>;

/** What a list reads of a match in a file. The rest is a `SavedMatch`, which other programs can write too. */
export const matchFileSchema = z.object({
  players: z.array(z.string()),
  revision: z.int(),
  seats: z.array(seatSchema).default([]),
  /** The winners by their player IDs, or `null` while the match is not over. */
  winners: z.array(z.string()).nullable().default(null),
});

/** Complete matches are checked by the engine, which knows their format. */
const savedMatchSchema = z.custom<SavedMatch>(
  (value) => typeof value === 'object' && value !== null,
);

/**
 * The player whose picture stays on the screen. With `null`, the picture follows the turns. In a
 * replay, it is the first player then.
 */
const viewerSchema = z.string().nullable();

/**
 * The name of the renderer from `game.json`, or `null` for the default. It does not change the
 * match, so saved matches do not keep it.
 */
const rendererSchema = z.string().min(1).max(100).nullable();

/** How loud the player wants effects and music, from 0 to 1. */
const soundSchema = z.object({
  effects: z.number().min(0).max(1),
  music: z.number().min(0).max(1),
});

export const toGameSchema = z.discriminatedUnion('type', [
  /** Starts a match, and ends the one before. The answer is `started` or `refused`. */
  z.object({
    type: z.literal('start'),
    settings: matchSettingsSchema,
    /** The match to continue, or `null` for a new one. */
    from: z
      .object({
        saved: savedMatchSchema,
        /**
         * `load` continues exactly with the saved state, and refuses another version of the rules.
         * `repeat` plays all commands again, as far as the rules still accept them.
         */
        how: z.enum(['load', 'repeat']),
      })
      .nullable(),
    viewer: viewerSchema,
    isPaused: z.boolean(),
    /** How long a computer player may think about one move, from the settings of the developer. */
    botTimeLimit: z.int().min(100).max(600_000).optional(),
    renderer: rendererSchema,
    /** Without it, the game is silent. */
    sound: soundSchema.optional(),
  }),
  /** Opens a recorded match to watch it. The answer is `started` or `refused`. */
  z.object({
    type: z.literal('replay'),
    settings: matchSettingsSchema,
    saved: savedMatchSchema,
    revision: z.int().min(0),
    viewer: viewerSchema,
    renderer: rendererSchema,
    sound: soundSchema.optional(),
  }),
  /** Shows a revision of the recorded match. The answer is `shown`, after the animation. */
  z.object({ type: z.literal('show'), revision: z.int().min(0), speed: z.number().positive() }),
  /**
   * Measures the recorded match at each revision. Only when its report says `canAnalyze`, as an older
   * game does not know it. The answer is `analysis`.
   */
  z.object({ type: z.literal('analyze') }),
  /** Changes the volumes. Only for a match that uses sound, as an older game does not know it. */
  z.object({ type: z.literal('sound'), sound: soundSchema }),
  z.object({ type: z.literal('leave') }),
  z.object({ type: z.literal('view'), viewer: viewerSchema }),
  /** Takes back the last command or timeout. */
  z.object({ type: z.literal('undo') }),
  /** Stops the computer players and the time limits. People can still play. */
  z.object({ type: z.literal('pause'), isPaused: z.boolean() }),
  /** Sends a command as any player. The answer is `answer` with the same ID. */
  z.object({
    type: z.literal('command'),
    id: z.int(),
    player: z.string(),
    command: z.unknown(),
  }),
  /** The answer is `pong`. Without it, the game is busy or stuck. */
  z.object({ type: z.literal('ping') }),
]);
export type ToGame = z.infer<typeof toGameSchema>;

const gameInfoSchema = z.object({
  id: z.string(),
  version: z.int(),
  players: z.object({ min: z.int(), max: z.int() }),
  /** The options as JSON Schema, or `null` when the schema has no equivalent. */
  optionsSchema: z.record(z.string(), z.unknown()).nullable(),
  /** The colors that the pieces of a player can have. It is empty when there is no choice. */
  colors: z.array(pieceColorSchema),
  /** The bots that a seat can have, in the order of the game. */
  bots: z.array(z.object({ id: z.string(), name: z.string(), description: z.string().nullable() })),
  /** The renderers from `game.json`. The first one that runs in a browser is the default. */
  renderers: z.array(z.object({ name: z.string(), kind: z.enum(['browser', 'terminal']) })),
  /** How the tutorial starts, or `null` for a game without one. */
  tutorial: z.object({ players: z.int().min(1), bot: z.string().nullable() }).nullable(),
});
export type GameInfo = z.infer<typeof gameInfoSchema>;

const positionSchema = z.object({
  revision: z.int(),
  /** The complete state with all secrets. */
  state: z.unknown(),
  /** What each player can see. */
  views: z.record(z.string(), z.unknown()),
});
export type MatchPosition = z.infer<typeof positionSchema>;

const eventSightSchema = z.object({
  /** The players who see the whole event. */
  all: z.array(z.string()),
  /** The players who see a changed event, such as one without the value of a card. */
  partly: z.array(z.string()),
});
export type EventSight = z.infer<typeof eventSightSchema>;

const logEntrySchema = z.object({
  revision: z.int(),
  /** The player who sent the command, or `null` for a timeout. */
  player: z.string().nullable(),
  /** One sentence for each event that the viewer sees, in the words of the game. */
  lines: z.array(z.string()),
});
export type LogEntry = z.infer<typeof logEntrySchema>;

const commandProblemSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});
/** Why a command was refused. */
export type CommandProblem = z.infer<typeof commandProblemSchema>;

const matchReportSchema = positionSchema.extend({
  /** The position before, or `null` at the start of the match. */
  before: positionSchema.nullable(),
  /** The complete match with all secrets. */
  saved: savedMatchSchema,
  /** Who can see each event. The first list is for the first entry of the history, and so on. */
  sights: z.array(z.array(eventSightSchema)),
  /** The moves as the viewer may read them, from the first to the last. */
  log: z.array(logEntrySchema),
  activePlayers: z.array(z.string()),
  /** The commands that the game lists for each player. */
  actions: z.record(z.string(), z.array(z.unknown())),
  result: z
    .object({
      winners: z.array(z.string()),
      ranking: z.array(z.array(z.string()).readonly()).readonly().optional(),
      scores: z.record(z.string(), z.number()).readonly().optional(),
    })
    .loose()
    .nullable(),
  /** The player whose picture is on the screen. */
  viewer: z.string(),
  /** What the viewer reads in a tutorial, or `null`. */
  lesson: z
    .object({
      step: z.int(),
      steps: z.int(),
      title: z.string(),
      text: z.string(),
      isOver: z.boolean(),
      /** Whether the renderer shows it, so that the Studio does not. */
      isShown: z.boolean(),
    })
    .nullable(),
  undoableSteps: z.int(),
  isPaused: z.boolean(),
  /** Whether the renderer can play sounds. */
  usesSound: z.boolean().default(false),
  /** Only for a recorded match. */
  replay: z
    .object({
      /** Why the replay can differ, such as another version of the rules. */
      warnings: z.array(z.string()),
      /** The first place where the rules give another match now, or `null`. */
      difference: z
        .object({
          revision: z.int(),
          path: z.string(),
          expected: z.unknown(),
          actual: z.unknown(),
        })
        .nullable(),
      /** It is lower than in the recording when a command does not work any more. */
      lastRevision: z.int(),
      /** Whether the page answers `analyze`. */
      canAnalyze: z.boolean().default(false),
    })
    .nullable(),
});
export type MatchReport = z.infer<typeof matchReportSchema>;

export const fromGameSchema = z.discriminatedUnion('type', [
  /** The page has loaded the game, and waits for a match. */
  z.object({ type: z.literal('ready'), game: gameInfoSchema }),
  /** The match from the last `start` follows. Nothing is left from the match before. */
  z.object({ type: z.literal('started') }),
  /** The match after each change, or `null` without a match. */
  z.object({ type: z.literal('match'), match: matchReportSchema.nullable() }),
  /** The match cannot start. An earlier match continues, if there is one. */
  z.object({ type: z.literal('refused'), message: z.string(), hasMatch: z.boolean() }),
  /** Something that the developer should know. The match continues. */
  z.object({ type: z.literal('notice'), message: z.string() }),
  z.object({ type: z.literal('pong') }),
  /** What `analyze` found, or why it could not. */
  z.object({
    type: z.literal('analysis'),
    analysis: matchAnalysisSchema.nullable(),
    problem: z.string().nullable(),
  }),
  z.object({ type: z.literal('shown'), revision: z.int() }),
  z.object({
    type: z.literal('answer'),
    id: z.int(),
    /** `null` when the command was accepted. */
    problem: commandProblemSchema.nullable(),
  }),
  /** The code of the game has a bug, or cannot be loaded. The match has stopped. */
  z.object({ type: z.literal('failed'), message: z.string(), stack: z.string().nullable() }),
]);
export type FromGame = z.infer<typeof fromGameSchema>;

const envelopeSchema = z.object({
  source: z.literal('boardgame-studio'),
  version: z.int(),
  message: z.unknown(),
});

/** Adds what the other side needs to recognize a message. */
export function wrapMessage(message: ToGame | FromGame): z.infer<typeof envelopeSchema> {
  return { source: 'boardgame-studio', version: CONTRACT_VERSION, message };
}

export type Unwrapped<Message> =
  | { readonly ok: true; readonly message: Message }
  | { readonly ok: false; readonly problem: string }
  /** The data comes from something else, such as a browser extension. */
  | null;

export function readMessageToGame(data: unknown): Unwrapped<ToGame> {
  return unwrap(data, toGameSchema);
}

export function readMessageFromGame(data: unknown): Unwrapped<FromGame> {
  return unwrap(data, fromGameSchema);
}

function unwrap<Message>(data: unknown, schema: z.ZodType<Message>): Unwrapped<Message> {
  const envelope = envelopeSchema.safeParse(data);
  if (!envelope.success) return null;
  const { version, message } = envelope.data;
  if (version !== CONTRACT_VERSION) {
    return {
      ok: false,
      problem: `The Studio and the game use different versions of their messages: ${version} and ${CONTRACT_VERSION}. Install the same version of all @boardgame-studio packages.`,
    };
  }
  const parsed = schema.safeParse(message);
  return parsed.success
    ? { ok: true, message: parsed.data }
    : { ok: false, problem: `A message is not valid:\n${z.prettifyError(parsed.error)}` };
}
