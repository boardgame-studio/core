import type { Duplex, Readable } from 'node:stream';
import { Problem, PLATFORM_VERSION, type SettingsStore } from '@boardgame-studio/studio-project';
import { readGamePage, writeServedGame } from '@boardgame-studio/studio-protocol';
import { startStudioServer } from './studio-server.js';

/**
 * Runs one game for the Studio app, which starts the `bgs` that is installed in the game. Prints one
 * line when the game is ready (`readServedGame` of `studio-protocol`), and returns when the server
 * has stopped.
 *
 * It opens no port, because it can run in a sandbox. The app holds the port, and passes each
 * connection through `channel`.
 *
 * It stops when `input` ends. The app holds the other side, so the server also ends when the app
 * crashes. The app keeps the list of games, so this one neither reads nor changes the list of
 * `bgs studio`.
 */
export async function serveGame(
  game: { readonly folder: string; readonly name: string },
  {
    port,
    channel,
    settings,
    input,
    print,
  }: {
    /** The port of the app, which is part of all addresses. */
    readonly port: number;
    readonly channel: Duplex;
    readonly settings: SettingsStore;
    readonly input: Readable;
    readonly print: (line: string) => void;
  },
): Promise<void> {
  const ended = new Promise<void>((resolve) => {
    for (const event of ['end', 'close', 'error'])
      input.once(event, () => {
        resolve();
      });
  });
  input.resume();
  const studio = await startStudioServer(NO_LIBRARY, { port, channel, settings });
  try {
    const page = new URL(await studio.openGame(game.folder));
    const id = readGamePage(page.pathname);
    if (id === null) throw new Error(`${page.href} is not the page of a game.`);
    print(
      writeServedGame({
        platformVersion: PLATFORM_VERSION,
        origin: page.origin,
        id,
        name: game.name,
      }),
    );
    await ended;
  } finally {
    input.destroy();
    await studio.close();
  }
}

const refuse = () => {
  throw new Problem('The Studio app keeps the list of games.');
};
const NO_LIBRARY = { folders: [], add: refuse, remove: refuse };
