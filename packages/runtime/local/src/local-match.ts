import type { GameCommand, GameEvent } from '@boardgame-studio/sdk';
import {
  createSession,
  type BrowserHost,
  type GameRenderer,
  type RunningRenderer,
} from '@boardgame-studio/renderer-protocol';
import { LocalRuntime, type LocalRuntimeOptions } from './local-runtime.js';

/** A match on this device, with its renderer. */
export interface LocalMatch<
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

/** Every host lets a renderer report a bug. */
interface AnyHost {
  readonly reportError: (error: unknown) => void;
}

/**
 * Connects a match with a renderer in a browser, and starts both. A bug in the renderer stops the
 * match and goes to `onError`, like a bug in the game.
 */
export function startBrowserMatch<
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
): Promise<LocalMatch<State, Command, Event, View, Options, PlayerEvent>> {
  return startLocalMatch(options, renderer, host);
}

/**
 * Connects a match with a renderer for any host, such as a terminal, and starts both. A bug in the
 * renderer stops the match and goes to `onError`, like a bug in the game.
 */
export async function startLocalMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
  Host extends AnyHost,
>(
  options: Omit<LocalRuntimeOptions<State, Command, Event, View, Options, PlayerEvent>, 'send'>,
  renderer: GameRenderer<View, Command, PlayerEvent, Host>,
  host: Omit<Host, 'reportError'>,
): Promise<LocalMatch<State, Command, Event, View, Options, PlayerEvent>> {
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
    running = await renderer.start({ ...host, reportError: fail } as Host, link.session);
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
