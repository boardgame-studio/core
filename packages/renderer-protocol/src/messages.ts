import { z, type GameResult, type JsonValue, type PlayerId } from '@boardgame-studio/game-sdk';

/** Increases when a renderer for the previous version could not understand the messages. */
export const RENDERER_PROTOCOL_VERSION = 1;

/**
 * What one player may know after a change. A renderer receives one when it starts, and after
 * every change of the match.
 *
 * Everything in it was filtered for this player, so a renderer can show all of it.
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
   * What happened since the last update, as this player may see it. It is empty in the first
   * update, and after a jump in a replay.
   */
  readonly events: readonly Event[];
  /** The players who may act now. */
  readonly activePlayers: readonly PlayerId[];
  /** The result of a finished match, or `null`. */
  readonly result: GameResult | null;
  /** The name to show for each player. */
  readonly names: Readonly<Record<PlayerId, string>>;
  /** When the time for a move ends, in milliseconds since 1970, or `null` without a limit. */
  readonly deadline: number | null;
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
  deadline: z.number().nullable(),
});

const refusedSchema = z.object({
  type: z.literal('refused'),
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
  z.object({ type: z.literal('command'), revision: revisionSchema, command: jsonSchema }),
  z.object({ type: z.literal('shown'), revision: revisionSchema }),
]);
