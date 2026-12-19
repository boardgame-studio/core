import { PlatformError } from '@boardgame-studio/game-sdk';
import type { HostMessage, RendererMessage, RendererUpdate } from './messages.js';
import type { RendererSession } from './renderer.js';

/** Both sides of a renderer session. The host delivers messages, and sends what the renderer sends. */
export interface SessionLink<View, Command, Event> {
  /** Give this to the renderer. */
  readonly session: RendererSession<View, Command, Event>;
  /** Passes a message from the core to the renderer. */
  readonly deliver: (message: HostMessage<View, Command, Event>) => void;
}

/**
 * Makes a session that knows no transport. `send` carries the renderer's messages: in memory,
 * through `postMessage`, or through a pipe.
 */
export function createSession<View, Command, Event>(
  send: (message: RendererMessage<Command>) => void,
): SessionLink<View, Command, Event> {
  const listeners = new Set<(message: HostMessage<View, Command, Event>) => void>();
  let update: RendererUpdate<View, Command, Event> | null = null;

  const session: RendererSession<View, Command, Event> = {
    get update() {
      return update;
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
      send({ type: 'command', revision: update.revision, command });
    },
    reportShown: (revision) => {
      send({ type: 'shown', revision });
    },
  };

  return {
    session,
    deliver: (message) => {
      if (message.type === 'update') update = message;
      for (const listener of [...listeners]) listener(message);
    },
  };
}
