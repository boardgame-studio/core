import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Readable, Writable } from 'node:stream';
import { runnerImport } from 'vite';
import {
  assignColors,
  PlatformError,
  randomBot,
  type AnyBot,
  type PlayerId,
} from '@boardgame-studio/sdk';
import type { TerminalHost } from '@boardgame-studio/renderer-protocol';
import { checkGame, checkRenderer } from '@boardgame-studio/studio-protocol';
import { startLocalMatch } from '@boardgame-studio/runtime-local';
import { Problem, readProject } from '@boardgame-studio/studio-project';
import { createStreamTerminal } from './terminal.js';
import { OWN_SETTINGS } from '../vite-base.js';

export interface PlayOptions {
  /** The name of the client in `game.json`. The default is the first one of kind `terminal`. */
  readonly client?: string | undefined;
  /** The same seed and moves give the same match. The default is new every time. */
  readonly seed?: string | undefined;
  /** How long a computer player waits before a move, in milliseconds. */
  readonly botDelay?: number;
  readonly input?: Readable;
  readonly output?: Writable & { readonly columns?: number };
}

/**
 * Plays a game in the terminal: the player against computer players, with a client of kind
 * `terminal`. Resolves when the match ends or the input ends.
 */
export async function playGame(folder: string, options: PlayOptions = {}): Promise<void> {
  const { input = process.stdin, output = process.stdout, botDelay = 500 } = options;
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
        ? `${manifest.name} has no client for the terminal. Write one in client/terminal, or add one to "clients" in game.json with "kind": "terminal".`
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
        ...OWN_SETTINGS,
        logLevel: 'error',
      })
    ).module;
  const { game, bots, notices } = await toProblem(async () =>
    checkGame({
      manifest,
      rules: await load(manifest.rules),
      bots: manifest.bots === undefined ? null : await load(manifest.bots),
    }),
  );
  const { module } = client;
  const renderer = await toProblem(async () =>
    checkRenderer<TerminalHost>(client.name, await load(module)),
  );
  // The first bot of the game plays every computer seat.
  const bot = bots.values().next().value?.bot ?? null;
  if (!bot && !game.getAvailableActions) {
    throw new Problem(
      `${manifest.name} has no bots and no "getAvailableActions", so the computer cannot play it.`,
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
  for (const notice of notices) terminal.write(`Note: ${notice}\n`);
  terminal.write(`${manifest.name}, against the computer. Seed: ${seed}\n`);

  const ended = Promise.withResolvers<undefined>();
  // The runtime calls `onChange` once already while it starts, before `match` is set.
  let isStarted = false;
  const match = await startLocalMatch(
    {
      game,
      setup: { players, seed },
      names,
      colors: assignColors(manifest.colors ?? [], players),
      bots: Object.fromEntries(computers.map((id) => [id, bot ?? (randomBot as AnyBot)])),
      botDelay,
      hidesBetweenPlayers: false,
      onChange: () => {
        // The client has shown the end already, because updates arrive before the change.
        if (isStarted && match.runtime.session.result !== null) {
          setImmediate(() => {
            ended.resolve(undefined);
          });
        }
      },
      onNotice: (message) => {
        terminal.write(`Note: ${message}\n`);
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

/** Turns a refused module into a `Problem`, which the CLI shows without a stack. */
async function toProblem<Value>(work: () => Promise<Value>): Promise<Value> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof PlatformError) throw new Problem(error.message);
    throw error;
  }
}
