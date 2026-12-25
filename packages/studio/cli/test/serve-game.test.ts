import { existsSync } from 'node:fs';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { SettingsStore } from '@boardgame-studio/studio-project';
import {
  getGameApi,
  getGamePage,
  readServedGame,
  type ServedGame,
} from '@boardgame-studio/studio-protocol';
import { expect, it, onTestFinished, vi } from 'vitest';
import { run } from '../src/run.js';
import { serveGame } from '../src/server/serve-game.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

it('runs one game until its input ends, and leaves the list of games alone', async () => {
  const folder = createFolder();
  const home = createFolder();
  copyGame('hearts', folder);
  vi.stubEnv('BGS_HOME', home);
  onTestFinished(() => {
    vi.unstubAllEnvs();
  });
  const input = new PassThrough();
  onTestFinished(() => {
    input.destroy();
  });
  let stopped: Promise<void> | undefined;
  const game = await new Promise<ServedGame>((resolve, reject) => {
    stopped = serveGame(
      { folder, name: 'Hearts' },
      {
        port: 0,
        settings: new SettingsStore(home, {}),
        input,
        print: (line) => {
          const read = readServedGame(line);
          if (read?.ok) resolve(read.game);
          else reject(new Error(line));
        },
      },
    );
    stopped.catch(reject);
  });
  expect(game).toMatchObject({ name: 'Hearts' });
  const get = (address: string) => fetch(new URL(address, game.origin));
  expect((await get(getGamePage(game.id))).status).toBe(200);
  const project = await get(`${getGameApi(game.id)}project`);
  expect(await project.json()).toMatchObject({ manifest: { name: 'Hearts' } });
  expect(await (await get('/api/library')).json()).toEqual([]);

  // As when the app closes or crashes.
  input.end();
  await stopped;
  await expect(get('/')).rejects.toThrow();
  expect(existsSync(path.join(home, 'library.json'))).toBe(false);
});

it('explains a folder without a game', async () => {
  await expect(run(['serve', createFolder()])).rejects.toThrow(/game\.json/);
});
