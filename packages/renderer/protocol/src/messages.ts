import {
  pieceColorSchema,
  z,
  type GameResult,
  type JsonValue,
  type Lesson,
  type PieceColor,
  type PlayerId,
} from '@boardgame-studio/sdk';

/** Increases when a renderer for the previous version could not understand the messages. */
export const RENDERER_PROTOCOL_VERSION = 2;

/**
 * What one player may know after a change. A renderer receives one when it starts, and after
 * every change of the match.
 *
 * Everything in it was filtered for this player, so a renderer can show all of it. It is enough to
 * draw the whole picture: a host may skip revisions, send one twice, or start anywhere, and the
 * picture must be the same with `events: []` (docs/decisions/clients.md).
 */
export interface RendererUpdate<View = unknown, Command = unknown, Event = unknown> {
  readonly type: 'update';
  /** The player who looks. */
  readonly playerId: PlayerId;
  /** The revision of the match. A command for an older revision is refused. */
  readonly revision: number;
  /** What `getPlayerView` returns for this player. */
  readonly view: View;
  /** The commands that this player can send now. It is empty when the player cannot act. */
  readonly actions: readonly Command[];
  /**
   * What happened since the last update, as this player may see it, only for animations. It is
   * empty in the first update, and after a jump in a replay.
   */
  readonly events: readonly Event[];
  /** The players who may act now. */
  readonly activePlayers: readonly PlayerId[];
  /** The result of a finished match, or `null`. */
  readonly result: GameResult | null;
  /** The name to show for each player. */
  readonly names: Readonly<Record<PlayerId, string>>;
  /**
   * The color of each player's pieces, from `colors` in `game.json`. It is missing when the game has
   * none, and may be missing in a test or an older host, so a client keeps colors of its own.
   */
  readonly colors?: Readonly<Record<PlayerId, PieceColor>>;
  /**
   * How many milliseconds the active players have left, measured when the host sent the update, or
   * `null` without a limit. Add it to the time of the device when the update arrives.
   */
  readonly remainingMs: number | null;
  /**
   * The ID of this player's command that made this revision, or `null` when something else made
   * it, such as another player, a computer player, a timeout or an undo.
   */
  readonly commandId: string | null;
  /**
   * What the player reads now, in a match that teaches the game. `actions` has only the moves that
   * fit it. The host shows it, unless the renderer says with `showsLessons` that it does.
   */
  readonly lesson?: Lesson;
}

/** Why a command was refused. It is safe to show to the player who sent the command. */
export interface Refusal {
  /** `rules` when the game refused the command, and `engine` when it never reached the game. */
  readonly source: 'engine' | 'rules';
  /** A stable code, such as `NOT_ACTIVE` or a code of the game. */
  readonly code: string;
  /** An explanation for people. */
  readonly message: string;
  readonly details?: JsonValue;
}

/** The answer to a command that the core did not accept. The match did not change. */
export interface CommandRefused<Command = unknown> {
  readonly type: 'refused';
  /** The command that this answers. */
  readonly commandId: string;
  readonly command: Command;
  readonly refusal: Refusal;
}

/** What the core of a game sends to the renderer of one player. */
export type HostMessage<View = unknown, Command = unknown, Event = unknown> =
  RendererUpdate<View, Command, Event> | CommandRefused<Command>;

/** A move of the player. The core checks it, so a renderer does not have to know the rules. */
export interface SendCommand<Command = unknown> {
  readonly type: 'command';
  /** The revision that the player saw. The core refuses a command for an older revision. */
  readonly revision: number;
  /**
   * Unique for the player within the match. A command that arrives again with the same ID gets the
   * same answer and does not run twice. The session makes it.
   */
  readonly commandId: string;
  readonly command: Command;
}

/**
 * The picture of a revision is complete, animations included. The host waits for it before a
 * computer player moves, so that the player sees each move.
 */
export interface Shown {
  readonly type: 'shown';
  readonly revision: number;
}

/** What a renderer sends to the core of a game. */
export type RendererMessage<Command = unknown> = SendCommand<Command> | Shown;

const revisionSchema = z.int().min(0);
const commandIdSchema = z.string().min(1).max(100);
const playerIdSchema = z.string().min(1);

const resultSchema = z.object({
  winners: z.array(playerIdSchema),
  ranking: z.array(z.array(playerIdSchema)).optional(),
  scores: z.record(z.string(), z.number()).optional(),
});

const jsonSchema = z.json();

const updateSchema = z.object({
  type: z.literal('update'),
  playerId: playerIdSchema,
  revision: revisionSchema,
  view: jsonSchema,
  actions: z.array(jsonSchema),
  events: z.array(jsonSchema),
  activePlayers: z.array(playerIdSchema),
  result: resultSchema.nullable(),
  names: z.record(z.string(), z.string()),
  colors: z.record(z.string(), pieceColorSchema).exactOptional(),
  remainingMs: z.number().min(0).nullable(),
  commandId: commandIdSchema.nullable(),
  lesson: z
    .object({
      step: z.int().min(1),
      steps: z.int().min(1),
      title: z.string(),
      text: z.string(),
      hints: z.record(z.string(), z.string()).exactOptional(),
      isOver: z.boolean(),
    })
    .exactOptional(),
});

const refusedSchema = z.object({
  type: z.literal('refused'),
  commandId: commandIdSchema,
  command: jsonSchema,
  refusal: z.object({
    source: z.enum(['engine', 'rules']),
    code: z.string().min(1),
    message: z.string(),
    details: jsonSchema.optional(),
  }),
});

/**
 * Checks a message that arrives from another process or another frame. The view, the commands, and
 * the events stay unchecked JSON, because the protocol knows no game.
 */
export const hostMessageSchema = z.discriminatedUnion('type', [updateSchema, refusedSchema]);

/** Checks a message from a renderer that runs in another process or another frame. */
export const rendererMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('command'),
    revision: revisionSchema,
    commandId: commandIdSchema,
    command: jsonSchema,
  }),
  z.object({ type: z.literal('shown'), revision: revisionSchema }),
]);
