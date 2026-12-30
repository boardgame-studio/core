import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { request as send } from 'node:http';
import type { LibraryFolder } from '@boardgame-studio/studio-protocol';
import { describe, expect, it, onTestFinished } from 'vitest';
import {
  findGames,
  toGameId,
  Library,
  readProject,
  SettingsStore,
} from '@boardgame-studio/studio-project';
import { startStudioServer } from '../src/server/studio-server.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

/** Creates a folder with games, which share their dependencies. */
function createGames(...names: string[]): string {
  const folder = createFolder();
  for (const name of names) {
    mkdirSync(path.join(folder, name));
    copyGame(name, path.join(folder, name), { modules: folder });
  }
  return folder;
}

async function start(library = new Library(createFolder())) {
  const settings = new SettingsStore(createFolder(), {});
  const studio = await startStudioServer(library, { port: 0, settings });
  onTestFinished(() => studio.close());
  const request = async (method: string, address: string, body?: unknown, headers = {}) => {
    const response = await fetch(new URL(`/api/${address}`, studio.url), {
      method,
      headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as unknown };
  };
  const { port } = new URL(studio.url);
  /** Node cannot send its own host header with `fetch`. */
  const get = (host: string, address: string) =>
    new Promise<{ status: number; text: string }>((resolve, reject) => {
      const outgoing = send(
        { host: '127.0.0.1', port, path: address, headers: { host: `${host}:${port}` } },
        (response) => {
          let text = '';
          response.on('data', (chunk: Buffer) => (text += chunk.toString()));
          response.on('end', () => {
            resolve({ status: response.statusCode ?? 0, text });
          });
        },
      );
      outgoing.on('error', reject);
      outgoing.end();
    });
  return { studio, library, request, get };
}

describe('findGames', () => {
  it('finds games below a folder, but not in packages', () => {
    const folder = createGames('oware', 'hearts');
    for (const other of ['node_modules/other', 'a/b/c/too-deep']) {
      mkdirSync(path.join(folder, other), { recursive: true });
      writeFileSync(path.join(folder, other, 'game.json'), '{}');
    }
    const games = [path.join(folder, 'hearts'), path.join(folder, 'oware')];
    expect(findGames(folder)).toEqual(games);
    expect(findGames(path.join(folder, 'oware'))).toEqual([games[1]]);
  });
});

describe('Library', () => {
  it('remembers folders anywhere, once each', () => {
    const home = path.join(createFolder(), 'new');
    const [one, two] = [createGames('oware'), path.join(createGames('hearts'), 'hearts')];
    for (const folder of [one, two, one]) new Library(home).add(folder);
    expect(new Library(home).folders).toEqual([two, one]);
    new Library(home).remove(one);
    expect(new Library(home).folders).toEqual([two]);
    expect(existsSync(path.join(one, 'oware/game.json'))).toBe(true);
  });

  it('adds no game that a folder in the list already contains', () => {
    const home = createFolder();
    const several = createGames('oware', 'hearts');
    new Library(home).add(several);
    new Library(home).add(path.join(several, 'oware'));
    expect(new Library(home).folders).toEqual([several]);
  });

  it('replaces the folders of games with a folder that contains them all', () => {
    const home = createFolder();
    const several = createGames('oware', 'hearts');
    const elsewhere = path.join(createGames('tic-tac-toe'), 'tic-tac-toe');
    for (const folder of [path.join(several, 'oware'), elsewhere, several]) {
      new Library(home).add(folder);
    }
    expect(new Library(home).folders).toEqual([several, elsewhere]);
  });

  it('refuses what is not a folder with games', () => {
    const library = new Library(createFolder());
    expect(() => {
      library.add('games/oware');
    }).toThrow('is not a complete path');
    expect(() => {
      library.add('~/no-such-folder');
    }).toThrow(path.join(homedir(), 'no-such-folder'));
    expect(() => {
      library.add(createFolder());
    }).toThrow('There is no game.json');
    expect(library.folders).toEqual([]);
  });

  it('never replaces a damaged file', () => {
    const home = createFolder();
    const file = path.join(home, 'library.json');
    writeFileSync(file, '{ "folders": ');
    expect(() => {
      new Library(home).add(createGames('oware'));
    }).toThrow('is damaged');
    expect(readFileSync(file, 'utf8')).toBe('{ "folders": ');
  });
});

describe('the Studio server', () => {
  it('adds, lists, and removes games from different places', async () => {
    const { request } = await start();
    const several = createGames('oware');
    mkdirSync(path.join(several, 'broken'));
    writeFileSync(path.join(several, 'broken/game.json'), '{ "name": ');
    const single = path.join(createGames('hearts'), 'hearts');
    for (const folder of [several, single]) {
      expect((await request('POST', 'library', { folder })).status).toBe(204);
    }
    const { body } = await request('GET', 'library');
    expect(body).toMatchObject([
      {
        folder: single,
        games: [
          {
            folder: single,
            name: 'Hearts',
            tags: expect.any(Array) as string[],
            players: null,
            builtAt: null,
            problem: null,
          },
        ],
      },
      {
        folder: several,
        games: [
          { name: null, problem: expect.stringContaining('is not valid JSON') as string },
          { name: 'Oware', problem: null },
        ],
      },
    ]);

    rmSync(several, { recursive: true });
    const [, missing] = (await request('GET', 'library')).body as LibraryFolder[];
    expect(missing).toEqual({ folder: several, games: [] });
    await request('DELETE', `library/${encodeURIComponent(several)}`);
    expect((await request('GET', 'library')).body).toMatchObject([{ folder: single }]);
  });

  it('lists each game once, also from an older list with a folder and its game', async () => {
    const home = createFolder();
    const several = createGames('oware', 'hearts');
    const oware = path.join(several, 'oware');
    writeFileSync(path.join(home, 'library.json'), JSON.stringify({ folders: [oware, several] }));
    const { request } = await start(new Library(home));
    const folders = (await request('GET', 'library')).body as LibraryFolder[];
    expect(folders.map(({ folder, games }) => [folder, games.map((game) => game.folder)])).toEqual([
      [oware, [oware]],
      [several, [path.join(several, 'hearts')]],
    ]);
  });

  it('gives each game an id that stays the same', async () => {
    const [first, second] = [createGames('oware'), createGames('oware', 'hearts')];
    const library = new Library(createFolder());
    library.add(first);
    library.add(second);
    const ids = async () => {
      const { request } = await start(library);
      const folders = (await request('GET', 'library')).body as LibraryFolder[];
      return folders.flatMap(({ games }) => games.map(({ id, folder }) => [id, folder]));
    };
    const expected = [
      ['hearts', path.join(second, 'hearts')],
      ['oware-2', path.join(second, 'oware')],
      ['oware', path.join(first, 'oware')],
    ];
    expect(await ids()).toEqual(expected);
    expect(await ids()).toEqual(expected);
  });

  it('forwards the API of each game, only for the Studio', async () => {
    const { request, library, studio } = await start();
    library.add(createGames('oware', 'hearts'));
    const [hearts, oware] = await Promise.all(
      ['hearts', 'oware'].map(async (id) => (await request('GET', `games/${id}/project`)).body),
    );
    expect(hearts).toMatchObject({ manifest: { name: 'Hearts' } });
    expect(oware).toMatchObject({ manifest: { name: 'Oware' } });
    expect((await request('PUT', 'games/oware/saves/0.1.0/one', { a: 1 })).status).toBe(204);
    expect((await request('GET', 'games/oware/saves/0.1.0/one')).body).toEqual({ a: 1 });
    expect((await request('GET', 'games/hearts/saves/0.1.0/one')).status).toBe(404);

    expect((await request('GET', 'games/other/project')).status).toBe(404);
    const { port } = new URL(studio.url);
    const page = { origin: `http://hearts.localhost:${port}` };
    expect((await request('GET', 'games/hearts/project', undefined, page)).status).toBe(403);
    const foreign = { origin: 'https://evil.example' };
    expect((await request('GET', 'games/hearts/project', undefined, foreign)).status).toBe(403);
    expect((await request('POST', 'library', { folder: '/' }, foreign)).status).toBe(403);
  });

  it('forwards the page of each game from its own name', async () => {
    const { get, library } = await start();
    library.add(createGames('oware', 'hearts'));
    const hearts = await get('hearts.localhost', '/bgs/game');
    expect(hearts.status).toBe(200);
    expect(hearts.text).toContain('<title>Hearts');
    expect((await get('hearts--2.localhost', '/bgs/game')).text).toContain('<title>Hearts');
    expect((await get('oware.localhost', '/bgs/game')).text).toContain('<title>Oware');
    expect((await get('other.localhost', '/bgs/game')).status).toBe(404);
    expect((await get('hearts.localhost', '/api/project')).status).toBe(403);
    // Another website can give its own name the address of this computer.
    expect((await get('evil.example', '/bgs/game')).status).toBe(403);
    expect((await get('evil.example', '/games')).status).toBe(403);
    expect((await get('localhost', '/games/hearts')).text).toContain('<div id="root">');
    expect((await get('localhost', '/games/Hearts')).status).toBe(404);
  });

  it('opens a game directly, and returns its address', async () => {
    const { studio } = await start();
    const folder = path.join(createGames('hearts'), 'hearts');
    const url = await studio.openGame(readProject(folder).folder);
    expect(url).toBe(new URL('/games/hearts', studio.url).href);
  });
});

describe('toGameId', () => {
  it('makes an id from the name of the folder', () => {
    expect(toGameId('/games/Ne ljuti se čoveče')).toBe('ne-ljuti-se-covece');
    expect(toGameId('/games/Đak_2--x')).toBe('dak-2-x');
    expect(toGameId('/games/---')).toBe('game');
    expect(toGameId(`/games/${'a'.repeat(39)}-b`)).toBe('a'.repeat(39));
  });
});
