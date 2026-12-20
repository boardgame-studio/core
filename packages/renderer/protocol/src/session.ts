import { PlatformError } from '@boardgame-studio/sdk';
import type { HostMessage, RendererMessage, RendererUpdate } from './messages.js';
import type { RendererSession } from './renderer.js';

/** Both sides of a renderer session. The host delivers messages, and sends what the renderer sends. */
export interface SessionLink<View, Command, Event> {
  /** Give this to the renderer. */
  readonly session: RendererSession<View, Command, Event>;
  /** Passes a message from the core to the renderer. */
  readonly deliver: (message: HostMessage<View, Command, Event>) => void;
}

/** A command that the host has not answered, with the revision it was for. */
interface Sent {
  readonly id: string;
  readonly revision: number;
}

/**
 * Makes a session that knows no transport. `send` carries the renderer's messages: in memory,
 * through `postMessage`, or through a pipe.
 *
 * The session makes the IDs of the commands: a part that differs for each session, and a counter,
 * so that a new session for the same player in the same match makes new IDs.
 */
export function createSession<View, Command, Event>(
  send: (message: RendererMessage<Command>) => void,
): SessionLink<View, Command, Event> {
  const listeners = new Set<(message: HostMessage<View, Command, Event>) => void>();
  const prefix = Math.random().toString(36).slice(2, 10);
  let counter = 0;
  let update: RendererUpdate<View, Command, Event> | null = null;
  let pending: readonly Sent[] = [];

  const session: RendererSession<View, Command, Event> = {
    get update() {
      return update;
    },
    get pending() {
      return pending.map(({ id }) => id);
    },
    onMessage: (listener) => {
      listeners.add(listener);
      if (update) listener(update);
      return () => {
        listeners.delete(listener);
      };
    },
    send: (command) => {
      if (!update) {
        throw new PlatformError(
          'NO_UPDATE',
          'A renderer cannot send a command before the first update.',
        );
      }
      counter += 1;
      const commandId = `${prefix}-${String(counter)}`;
      const { revision } = update;
      pending = [...pending, { id: commandId, revision }];
      send({ type: 'command', revision, commandId, command });
      return commandId;
    },
    reportShown: (revision) => {
      send({ type: 'shown', revision });
    },
  };

  return {
    session,
    deliver: (message) => {
      if (message.type === 'update') {
        update = message;
        // A newer revision answers every command for an older one.
        pending = pending.filter(
          ({ id, revision }) => id !== message.commandId && revision >= message.revision,
        );
      } else {
        pending = pending.filter(({ id }) => id !== message.commandId);
      }
      for (const listener of [...listeners]) listener(message);
    },
  };
}
