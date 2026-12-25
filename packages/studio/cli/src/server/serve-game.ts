import type { Readable } from 'node:stream';
import { Problem, PLATFORM_VERSION, type SettingsStore } from '@boardgame-studio/studio-project';
import { readGamePage, writeServedGame } from '@boardgame-studio/studio-protocol';
import { startStudioServer } from './studio-server.js';

/**
 * Runs one game for the Studio app, which starts the `bgs` that is installed in the game. Prints one
 * line when the game is ready (`readServedGame` of `studio-protocol`), and returns when the server
 * has stopped.
 *
 * It stops when `input` ends. The app holds the other side, so the server also ends when the app
 * crashes. The app keeps the list of games, so this one neither reads nor changes the list of
 * `bgs studio`.
 */
export async function serveGame(
  game: { readonly folder: string; readonly name: string },
  {
    port,
    settings,
    input,
    print,
  }: {
    /** 0 takes a free one. The next free port is used when this one is busy. */
    readonly port: number;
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
  const studio = await startStudioServer(NO_LIBRARY, { port, settings });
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
