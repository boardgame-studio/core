import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Readable, Writable } from 'node:stream';
import { runnerImport } from 'vite';
import {
  randomAgent,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerAgent,
  type PlayerId,
} from '@boardgame-studio/sdk';
import type { GameRenderer, TerminalHost } from '@boardgame-studio/renderer-protocol';
import { startLocalMatch } from '@boardgame-studio/runtime-local';
import { Problem } from '../problem.js';
import { readProject } from '../project/read-project.js';
import { createStreamTerminal } from './terminal.js';

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
type AnyAgent = PlayerAgent<unknown, GameCommand>;
type AnyRenderer = GameRenderer<unknown, GameCommand, GameEvent, TerminalHost>;

export interface PlayOptions {
  /** The name of the client in `game.json`. The default is the first one of kind `terminal`. */
  readonly client?: string | undefined;
  /** The same seed and moves give the same match. The default is new every time. */
  readonly seed?: string | undefined;
  /** How long a computer player waits before a move, in milliseconds. */
  readonly agentDelay?: number;
  readonly input?: Readable;
  readonly output?: Writable & { readonly columns?: number };
}

/**
 * Plays a game in the terminal: the player against computer players, with a client of kind
 * `terminal`. Resolves when the match ends or the input ends.
 */
export async function playGame(folder: string, options: PlayOptions = {}): Promise<void> {
  const { input = process.stdin, output = process.stdout, agentDelay = 500 } = options;
  const project = readProject(folder);
  const { manifest } = project;
  const terminals = manifest.clients.filter(({ kind }) => kind === 'terminal');
  const client =
    options.client === undefined
      ? terminals[0]
      : terminals.find(({ name }) => name === options.client);
  if (!client) {
    throw new Problem(
      options.client === undefined
        ? `${manifest.name} has no client for the terminal. Add one to "clients" in game.json, with "kind": "terminal".`
        : `${manifest.name} has no client "${options.client}" for the terminal. Choose one of: ${terminals.map(({ name }) => name).join(', ') || 'none'}.`,
    );
  }
  if (client.module === undefined) {
    throw new Problem(
      `The client "${client.name}" must name its "module" in game.json to run in the terminal.`,
    );
  }

  const load = async (file: string) =>
    (
      await runnerImport<Record<string, unknown>>(path.join(project.folder, file), {
        root: project.folder,
        configFile: false,
        logLevel: 'error',
      })
    ).module;
  const game = (await load(manifest.rules)).default as AnyGame | undefined;
  if (typeof game?.setup !== 'function') {
    throw new Problem(`${manifest.rules} has no default export from "defineGame".`);
  }
  const renderer = (await load(client.module)).default as AnyRenderer | undefined;
  if (typeof renderer?.start !== 'function') {
    throw new Problem(`${client.module} has no default export from "defineRenderer".`);
  }
  const agent = manifest.agents === undefined ? null : findAgent(await load(manifest.agents));
  if (!agent && !game.getAvailableActions) {
    throw new Problem(
      `${manifest.name} has no agents and no "getAvailableActions", so the computer cannot play it.`,
    );
  }

  const count = game.players.min;
  const players: PlayerId[] = Array.from({ length: count }, (_, index) => `p${String(index + 1)}`);
  const [human = 'p1', ...computers] = players;
  const names = Object.fromEntries([
    [human, 'You'],
    ...computers.map((id, index) => [
      id,
      computers.length === 1 ? 'Computer' : `Computer ${String(index + 1)}`,
    ]),
  ]) as Record<PlayerId, string>;
  const terminal = createStreamTerminal(input, output);
  const seed = options.seed ?? randomUUID();
  terminal.write(`${manifest.name}, against the computer. Seed: ${seed}\n`);

  const ended = Promise.withResolvers<undefined>();
  // The runtime calls `onChange` once already while it starts, before `match` is set.
  let isStarted = false;
  const match = await startLocalMatch(
    {
      game,
      setup: { players, seed },
      names,
      agents: Object.fromEntries(computers.map((id) => [id, agent ?? (randomAgent as AnyAgent)])),
      agentDelay,
      hidesBetweenPlayers: false,
      onChange: () => {
        // The client has shown the end already, because updates arrive before the change.
        if (isStarted && match.runtime.session.result !== null) {
          setImmediate(() => {
            ended.resolve(undefined);
          });
        }
      },
      onError: (error) => {
        ended.reject(
          error instanceof Error ? error : new Error('The match stopped.', { cause: error }),
        );
      },
    },
    renderer,
    terminal,
  );
  isStarted = true;
  try {
    await Promise.race([ended.promise, terminal.closed]);
  } finally {
    await match.stop();
    terminal.close();
  }
}

/** The first agent that the agents module of the game exports. */
function findAgent(module: Record<string, unknown>): AnyAgent | null {
  for (const value of Object.values(module)) {
    if (
      typeof value === 'object' &&
      value !== null &&
      'chooseCommand' in value &&
      typeof value.chooseCommand === 'function'
    ) {
      return value as AnyAgent;
    }
  }
  return null;
}
