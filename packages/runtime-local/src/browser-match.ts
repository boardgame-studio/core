import type { GameCommand, GameEvent } from '@boardgame-studio/game-sdk';
import {
  createSession,
  type BrowserHost,
  type GameRenderer,
  type RunningRenderer,
} from '@boardgame-studio/renderer-protocol';
import { LocalRuntime, type LocalRuntimeOptions } from './local-runtime.js';

/** A match on this device, with its renderer. */
export interface BrowserMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly runtime: LocalRuntime<State, Command, Event, View, Options, PlayerEvent>;
  /** Stops the match, and then the renderer. */
  stop(): Promise<void>;
}

/**
 * Connects a match with a renderer, and starts both. A bug in the renderer stops the match and goes
 * to `onError`, like a bug in the game.
 */
export async function startBrowserMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  options: Omit<LocalRuntimeOptions<State, Command, Event, View, Options, PlayerEvent>, 'send'>,
  renderer: GameRenderer<View, Command, PlayerEvent, BrowserHost>,
  host: Omit<BrowserHost, 'reportError'>,
): Promise<BrowserMatch<State, Command, Event, View, Options, PlayerEvent>> {
  let isStopped = false;
  const fail = (error: unknown) => {
    if (isStopped) return;
    runtime.stop();
    options.onError(error);
  };
  const link = createSession<View, Command, PlayerEvent>((message) => {
    runtime.receive(message);
  });
  const runtime = new LocalRuntime({ ...options, send: link.deliver, onError: fail });
  let running: RunningRenderer;
  try {
    running = await renderer.start({ ...host, reportError: fail }, link.session);
  } catch (error) {
    runtime.stop();
    throw error;
  }
  runtime.start();
  return {
    runtime,
    async stop() {
      isStopped = true;
      runtime.stop();
      await running.stop();
    },
  };
}
