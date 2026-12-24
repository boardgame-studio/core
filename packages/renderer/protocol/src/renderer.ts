import type { HostMessage, RendererUpdate } from './messages.js';
import { RENDERER_PROTOCOL_VERSION } from './messages.js';

/**
 * The renderer's side of one match. Messages from the core arrive here, and the player's commands
 * leave from here.
 */
export interface RendererSession<View = unknown, Command = unknown, Event = unknown> {
  /** The newest update, or `null` before the first one. */
  readonly update: RendererUpdate<View, Command, Event> | null;

  /**
   * Calls the listener for every message from the core. A listener that comes after the first
   * update receives the newest update at once. Returns a function that removes the listener.
   */
  readonly onMessage: (
    listener: (message: HostMessage<View, Command, Event>) => void,
  ) => () => void;

  /** Sends a move of the player, for the revision of the newest update. Returns its ID. */
  readonly send: (command: Command) => string;

  /**
   * The IDs of the commands that the host has not answered yet, oldest first. Listeners of
   * `onMessage` hear about a change with the message that caused it.
   */
  readonly pending: readonly string[];

  /** Reports that the picture of a revision is complete, animations included. */
  readonly reportShown: (revision: number) => void;
}

/** A renderer that runs. */
export interface RunningRenderer {
  /** Removes everything that the renderer made, and frees its resources. */
  readonly stop: () => Promise<void>;
}

/**
 * Shows a match to one player, and sends that player's commands. It decides how the game looks,
 * how the player acts, and what stays on the screen.
 *
 * `Host` is where it draws, such as an HTML element or a terminal. The host of the match gives it.
 */
export interface GameRenderer<View = unknown, Command = unknown, Event = unknown, Host = unknown> {
  /** The version of the protocol that the renderer understands. */
  readonly protocol: typeof RENDERER_PROTOCOL_VERSION;
  /** Whether the renderer shows the `lesson` of an update itself. Otherwise the host shows it. */
  readonly showsLessons?: boolean;
  readonly start: (
    host: Host,
    session: RendererSession<View, Command, Event>,
  ) => Promise<RunningRenderer>;
}

/** Defines a renderer for the current version of the protocol. */
export function defineRenderer<View, Command, Event, Host>(
  renderer: Omit<GameRenderer<View, Command, Event, Host>, 'protocol'>,
): GameRenderer<View, Command, Event, Host> {
  return { ...renderer, protocol: RENDERER_PROTOCOL_VERSION };
}
