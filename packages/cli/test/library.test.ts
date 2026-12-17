import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import type { LibraryFolder, OpenedGame, ProjectInfo } from '@boardgame-studio/studio-protocol';
import { describe, expect, it, onTestFinished } from 'vitest';
import { findGames } from '../src/project/find-games.js';
import { Library } from '../src/project/library.js';
import { startStudioServer } from '../src/server/studio-server.js';
import { copyGame, createFolder } from './game-folder.js';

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
  const studio = await startStudioServer(library, { port: 0 });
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
  const open = (folder: string, headers = {}) =>
    request('POST', `games/${encodeURIComponent(folder)}`, undefined, headers);
  return { studio, library, request, open };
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
      { folder: single, games: [{ folder: single, name: 'Hearts', problem: null }] },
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

  it('starts one server for each game', async () => {
    const { studio, library, open } = await start();
    const folder = createGames('oware', 'hearts');
    library.add(folder);
    const [oware, sameOware, hearts] = await Promise.all(
      ['oware', 'oware', 'hearts'].map(async (name) => {
        const { body } = await open(path.join(folder, name));
        return (body as OpenedGame).url;
      }),
    );
    expect(sameOware).toBe(oware);
    expect(hearts).not.toBe(oware);
    const project = (await (await fetch(`${hearts}api/project`)).json()) as ProjectInfo;
    expect(project).toMatchObject({ manifest: { name: 'Hearts' }, gamesUrl: studio.url });
  });

  it('opens only games from the list, and only for the Studio', async () => {
    const { library, open, request } = await start();
    const folder = createGames('oware');
    const game = path.join(folder, 'oware');
    expect((await open(game)).status).toBe(404);
    library.add(folder);
    const foreign = { origin: 'https://evil.example' };
    expect((await open(game, foreign)).status).toBe(403);
    expect((await request('POST', 'library', { folder }, foreign)).status).toBe(403);
  });
});
