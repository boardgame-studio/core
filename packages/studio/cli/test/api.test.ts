import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { z } from '@boardgame-studio/sdk';
import type { Job, MatchNumbers, ServerEvent } from '@boardgame-studio/studio-protocol';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  OpenProject,
  PLATFORM_VERSION,
  REFRESH_DELAY,
  readProject,
} from '@boardgame-studio/studio-project';
import { StudioApi } from '../src/server/api.js';
import { createProjectSource } from '../src/server/game-source.js';
import type { JobType } from '../src/server/jobs.js';
import { simulateGame } from '../src/simulate/simulate-game.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

async function start({
  name = 'hearts',
  jobs = {},
  prepare,
}: {
  name?: string;
  jobs?: Readonly<Record<string, JobType<unknown>>>;
  /** Changes the files of the game before it opens. */
  prepare?: (folder: string) => void;
} = {}) {
  const folder = createFolder();
  copyGame(name, folder);
  prepare?.(folder);
  const project = new OpenProject(readProject(folder));
  const api = new StudioApi(createProjectSource(project), jobs);
  const server: Server = createServer((request, response) => {
    void api.handle(request, response).then((isDone) => {
      if (!isDone) response.writeHead(418).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(() => {
    api.close();
    server.closeAllConnections();
    server.close();
  });
  const origin = `http://localhost:${(server.address() as AddressInfo).port}`;
  const request = async (method: string, address: string, body?: unknown, headers = {}) => {
    const response = await fetch(`${origin}/api/${address}`, {
      method,
      headers: { ...(body !== undefined && { 'content-type': 'application/json' }), ...headers },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as unknown };
  };
  return { folder, project, origin, request };
}

describe('the project', () => {
  it('is described, also without git', async () => {
    const { request } = await start();
    expect(await request('GET', 'project')).toMatchObject({
      status: 200,
      body: {
        manifest: { name: 'Hearts' },
        platformVersion: PLATFORM_VERSION,
        code: null,
        bundle: null,
        problem: null,
      },
    });
  });

  it('knows its commit, and whether the game has changed since', async () => {
    const { request, folder } = await start();
    const git = (...args: string[]) =>
      execFileSync('git', ['-C', folder, '-c', 'user.name=T', '-c', 'user.email=t@t', ...args], {
        encoding: 'utf8',
      }).trim();
    git('init', '-q');
    writeFileSync(path.join(folder, '.gitignore'), 'node_modules');
    git('add', '.');
    git('commit', '-q', '-m', 'Start');
    const commit = git('rev-parse', 'HEAD');
    await request('PUT', 'saves/0.1.0/one', {});
    expect((await request('GET', 'project')).body).toMatchObject({
      code: { commit, hasChanges: false },
    });
    writeFileSync(path.join(folder, 'notes.md'), 'x');
    expect((await request('GET', 'project')).body).toMatchObject({
      code: { commit, hasChanges: true },
    });
  });

  it('reports a problem, and keeps the last good manifest', async () => {
    const { request, folder, project } = await start();
    writeFileSync(path.join(folder, 'game.json'), '{}');
    project.refresh();
    expect((await request('GET', 'project')).body).toMatchObject({
      manifest: { name: 'Hearts' },
      problem: expect.stringContaining('has problems') as string,
    });
  });

  it('reads a file again when it is complete, also after a change to an empty file', () => {
    vi.useFakeTimers();
    onTestFinished(() => {
      vi.useRealTimers();
    });
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const project = new OpenProject(readProject(folder));
    const changed = vi.fn();
    project.onChange(changed);
    const manifest = path.join(folder, 'game.json');
    const content = readFileSync(manifest, 'utf8');
    // An editor empties the file first, and the watcher reports only that.
    writeFileSync(manifest, '');
    project.refreshSoon();
    writeFileSync(manifest, content.replace('"name": "Tic-tac-toe"', '"name": ""'));
    vi.advanceTimersByTime(REFRESH_DELAY);
    expect(changed).toHaveBeenCalledOnce();
    expect(project.problem).toContain('has problems');
  });

  it('lists its assets, and those of its plugins', async () => {
    const { request } = await start();
    expect((await request('GET', 'assets')).body).toEqual([
      {
        id: 'playing-cards:card-back',
        path: '@boardgame-studio/plugin-playing-cards/assets/card-back.svg',
        size: expect.any(Number) as number,
      },
    ]);
  });
});

describe('guides', () => {
  const prepare = (folder: string) => {
    mkdirSync(path.join(folder, 'docs'));
    writeFileSync(
      path.join(folder, 'docs/rules.md'),
      '# Rules\n\nPlay ![a card](playing-cards:card-back).',
    );
    const file = path.join(folder, 'game.json');
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as object;
    writeFileSync(
      file,
      JSON.stringify({ ...manifest, guides: [{ title: 'Rules', file: 'docs/rules.md' }] }),
    );
  };

  it('are read by their place in game.json', async () => {
    const { request } = await start({ prepare });
    expect((await request('GET', 'guides/0')).body).toEqual({
      title: 'Rules',
      text: '# Rules\n\nPlay ![a card](playing-cards:card-back).',
    });
    expect((await request('GET', 'guides/1')).status).toBe(404);
    expect((await request('GET', 'guides/x')).status).toBe(404);
  });

  it('show the images of the assets, and nothing else', async () => {
    const { origin } = await start({ prepare });
    const image = await fetch(`${origin}/api/assets/playing-cards%3Acard-back`);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toBe('image/svg+xml');
    expect(image.headers.get('content-security-policy')).toContain('sandbox');
    expect((await image.text()).startsWith('<svg')).toBe(true);
    expect((await fetch(`${origin}/api/assets/game`)).status).toBe(404);
    expect((await fetch(`${origin}/api/assets/..%2Fgame.json`)).status).toBe(404);
  });
});

describe('saves', () => {
  it('are written, listed, read, and deleted', async () => {
    const { request, folder } = await start();
    expect((await request('GET', 'saves')).body).toEqual([]);
    const name = encodeURIComponent('Kraj čekića (2)');
    expect((await request('PUT', `saves/0.1.0/${name}`, { players: [], revision: 1 })).status).toBe(
      204,
    );
    await request('PUT', `saves/0.1.0/${name}`, { players: [], revision: 2 });
    expect((await request('GET', 'saves')).body).toEqual([
      {
        version: '0.1.0',
        name: 'Kraj čekića (2)',
        savedAt: expect.any(String) as string,
        moves: 2,
        seats: [],
        winners: null,
      },
    ]);
    expect(await request('GET', `saves/0.1.0/${name}`)).toEqual({
      status: 200,
      body: { players: [], revision: 2 },
    });
    expect(readFileSync(path.join(folder, '.bgs/0.1.0/saves/Kraj čekića (2).json'), 'utf8')).toBe(
      '{"players":[],"revision":2}',
    );
    expect((await request('DELETE', `saves/0.1.0/${name}`)).status).toBe(204);
    expect((await request('GET', `saves/0.1.0/${name}`)).status).toBe(404);
  });

  it('cannot leave the game folder', async () => {
    const { request, folder } = await start();
    for (const name of ['..%2F..%2Fgame', '%2Fetc%2Fpasswd', '..%5Cgame', '%00', '%E0%A4%A']) {
      expect((await request('PUT', `saves/0.1.0/${name}`, {})).status).toBe(400);
      expect((await request('GET', `saves/0.1.0/${name}`)).status).toBe(400);
    }
    const outside = createFolder();
    for (const version of ['..', '1', '0.1.0-next', 'saves']) {
      expect(
        (await request('PUT', `saves/${encodeURIComponent(version)}/one`, {})).status,
      ).not.toBe(204);
    }
    expect(existsSync(path.join(folder, '.bgs'))).toBe(false);
    mkdirSync(path.join(folder, '.bgs/0.1.0'), { recursive: true });
    symlinkSync(outside, path.join(folder, '.bgs/0.1.0/saves'), 'junction');
    expect(await request('PUT', 'saves/0.1.0/one', {})).toMatchObject({
      status: 400,
      body: { message: expect.stringContaining('not a link') as string },
    });
  });

  it('must be JSON', async () => {
    const { origin } = await start();
    const put = (type: string, body: string) =>
      fetch(`${origin}/api/saves/0.1.0/one`, {
        method: 'PUT',
        headers: { 'content-type': type },
        body,
      });
    expect((await put('text/plain', '{}')).status).toBe(415);
    expect((await put('application/json', '{')).status).toBe(400);
  });
});

describe('the numbers of a kept match', () => {
  it('come from its build', async () => {
    const { folder, request } = await start({ name: 'tic-tac-toe' });
    // The simulation makes the build, and gives a finished match.
    const { report } = await simulateGame(folder, { matches: 1, workers: 1, name: 'first' });
    const { body: match } = await request('GET', 'simulations/0.0.0/first/matches/0');
    await request('PUT', 'playtests/0.0.0/one', match);
    const played = report.matches[0];
    const at = 'playtests/0.0.0/one/numbers';
    const { status, body } = await request('GET', at);
    expect(status).toBe(200);
    const { moves, turns } = body as MatchNumbers;
    expect(moves).toHaveLength(2);
    expect(moves.reduce((sum, count) => sum + count, 0)).toBe(played?.commands);
    // The players take turns after each move.
    expect(turns).toBe(played?.commands);
    expect(body).toMatchObject({ problems: [] });

    expect((await request('GET', 'playtests/0.0.0/other/numbers')).status).toBe(404);
    expect((await request('DELETE', at)).status).toBe(404);
    await request('PUT', 'playtests/0.9.0/one', match);
    expect(await request('GET', 'playtests/0.9.0/one/numbers')).toMatchObject({
      status: 409,
      body: { message: 'Make a build of version 0.9.0 to see the numbers of this match.' },
    });
  }, 60_000);
});

describe('playtests', () => {
  it('say who plays, and who has won', async () => {
    const { request } = await start();
    const match = {
      players: ['player-1', 'player-2'],
      revision: 5,
      seats: [
        { name: 'Ana', bot: null },
        { name: 'Player 2', bot: 'first' },
      ],
    };
    await request('PUT', 'playtests/0.2.0/one', { ...match, winners: ['player-1'] });
    await request('PUT', 'playtests/0.2.0/other', { no: 'match' });
    expect((await request('GET', 'playtests')).body).toEqual([
      {
        version: '0.2.0',
        name: 'one',
        savedAt: expect.any(String) as string,
        moves: 5,
        seats: match.seats,
        winners: ['Ana'],
      },
    ]);
    expect((await request('GET', 'saves')).body).toEqual([]);
  });
});

describe('simulations', () => {
  it('are listed, read with the charts of the game, and deleted', async () => {
    const { folder, request } = await start({ name: 'tic-tac-toe' });
    expect(await request('GET', 'simulations')).toEqual({ status: 200, body: [] });
    await simulateGame(folder, { matches: 3, workers: 1, name: 'first', page: true });
    writeFileSync(path.join(folder, '.bgs/0.0.0/simulations/broken.json'), '{}');
    writeFileSync(path.join(folder, 'analytics.json'), '{"version":1,"hide":["turns"]}');
    expect((await request('GET', 'simulations')).body).toMatchObject([
      { version: '0.0.0', name: 'first', bots: ['Random', 'Random'], matches: 3, failed: 0 },
    ]);
    expect(await request('GET', 'simulations/0.0.0/first')).toMatchObject({
      status: 200,
      body: { report: { summary: { matches: 3 } }, analytics: { hide: ['turns'] } },
    });
    expect((await request('GET', 'simulations/0.0.0/missing')).status).toBe(404);
    const titles = async () =>
      ((await request('GET', 'simulations')).body as { title: string | null }[]).map(
        ({ title }) => title,
      );
    const rename = async (title: string, name = 'first') =>
      (await request('PATCH', `simulations/0.0.0/${name}`, { title })).status;
    expect(await titles()).toEqual([null]);
    expect(await rename('  Cheaper cards: try 2 ')).toBe(204);
    expect(await titles()).toEqual(['Cheaper cards: try 2']);
    expect(await rename('x'.repeat(81))).toBeGreaterThan(399);
    expect(await rename('Lost', 'missing')).toBeGreaterThan(399);
    expect(await titles()).toEqual(['Cheaper cards: try 2']);
    expect(await rename(' ')).toBe(204);
    expect(await titles()).toEqual([null]);
    await rename('Again');
    expect((await request('GET', 'simulations/..%2f/first')).status).toBeGreaterThan(399);
    expect((await request('DELETE', 'simulations/0.0.0/first')).status).toBe(204);
    expect(existsSync(path.join(folder, '.bgs/0.0.0/simulations/first.html'))).toBe(false);
    expect(existsSync(path.join(folder, '.bgs/0.0.0/simulations/first.title.txt'))).toBe(false);
  }, 60_000);
});

describe('a match of a simulation', () => {
  it('is played again with the build that played it', async () => {
    const { folder, request } = await start({ name: 'tic-tac-toe' });
    const { report } = await simulateGame(folder, { matches: 4, workers: 1, name: 'first' });
    const at = (index: number | string) => `simulations/0.0.0/first/matches/${index}`;
    const { status, body } = await request('GET', at(1));
    expect(status).toBe(200);
    const { commands, seed, winners } = report.matches[1] ?? {};
    expect(body).toMatchObject({
      seed,
      revision: commands,
      // The bots change seats after each match.
      seats: [
        { name: 'Random 2', bot: 'Random' },
        { name: 'Random 1', bot: 'Random' },
      ],
      winners: winners?.map((seat) => `p${seat + 1}`),
    });
    expect((await request('GET', at(4))).status).toBe(404);
    expect((await request('GET', at('x'))).status).toBe(404);
    expect((await request('DELETE', at(1))).status).toBe(404);
    expect((await request('GET', 'simulations/0.0.0/other/matches/1')).status).toBe(404);

    const file = path.join(folder, 'core/src/rules/index.ts');
    writeFileSync(file, `${readFileSync(file, 'utf8')}\nexport const changed = 'yes';\n`);
    await simulateGame(folder, { matches: 1, workers: 1, name: 'second' });
    expect(await request('GET', at(1))).toMatchObject({
      status: 409,
      body: { message: expect.stringContaining('has other code now') as string },
    });
    rmSync(path.join(folder, '.bgs/0.0.0/build'), { recursive: true });
    expect(await request('GET', at(1))).toMatchObject({
      status: 409,
      body: { message: expect.stringContaining('is gone') as string },
    });
  }, 60_000);
});

describe('jobs', () => {
  /** Waits until it is cancelled, or fails, or returns the double. */
  const double: JobType<unknown> = {
    inputSchema: z.number(),
    async run(input, { report, signal }) {
      report(0.5);
      if (input === 0) {
        await new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => {
            reject(new Error('stopped'));
          });
        });
      }
      if (input === 1) throw new Error('One is not possible.');
      return Number(input) * 2;
    },
  };

  it('report progress, results, and errors', async () => {
    const { request, origin } = await start({ jobs: { double } });
    const stream = await fetch(`${origin}/api/events`);
    const events: ServerEvent[] = [];
    void (async () => {
      const decoder = new TextDecoder();
      for await (const chunk of stream.body ?? []) {
        for (const [, json = ''] of decoder.decode(chunk).matchAll(/data: (.*)/g)) {
          events.push(JSON.parse(json) as ServerEvent);
        }
      }
    })().catch(() => undefined);

    const started = await request('POST', 'jobs', { type: 'double', input: 21 });
    expect(started).toMatchObject({ status: 201, body: { status: 'running', progress: 0 } });
    await vi.waitFor(() => {
      expect(events).toHaveLength(3);
    });
    expect(events.map((event) => event.type === 'job-changed' && event.job)).toMatchObject([
      { status: 'running', progress: 0 },
      { status: 'running', progress: 0.5 },
      { status: 'done', progress: 1, result: 42 },
    ]);
    await request('POST', 'jobs', { type: 'double', input: 1 });
    await vi.waitFor(async () => {
      const jobs = (await request('GET', 'jobs')).body as Job[];
      expect(jobs[1]).toMatchObject({ status: 'failed', error: 'One is not possible.' });
    });
  });

  it('can be cancelled', async () => {
    const { request } = await start({ jobs: { double } });
    const { id } = (await request('POST', 'jobs', { type: 'double', input: 0 })).body as Job;
    expect((await request('DELETE', `jobs/${id}`)).status).toBe(204);
    expect((await request('GET', 'jobs')).body).toMatchObject([{ status: 'cancelled' }]);
    expect((await request('DELETE', 'jobs/other')).status).toBe(404);
  });

  it('need a known type and valid input', async () => {
    const { request } = await start({ jobs: { double } });
    for (const body of [{ type: 'other', input: 1 }, { type: 'double', input: 'x' }, [], null]) {
      expect((await request('POST', 'jobs', body)).status).toBe(400);
    }
  });
});

describe('the server', () => {
  it('refuses other websites, and the page of the game', async () => {
    const { request, origin } = await start();
    const status = async (headers: object) =>
      (await request('PUT', 'saves/0.1.0/one', {}, headers)).status;
    expect(await status({ origin })).toBe(204);
    expect(await status({ origin: 'https://evil.example' })).toBe(403);
    expect(await status({ origin: origin.replace('localhost', '127.0.0.1') })).toBe(403);
    expect(await status({ origin: 'null' })).toBe(403);
    const game = await fetch(`${origin.replace('localhost', '127.0.0.1')}/api/project`);
    expect(game.status).toBe(403);
  });

  it('knows only its own addresses', async () => {
    const { request, origin } = await start();
    expect((await request('GET', 'other')).status).toBe(404);
    expect((await request('POST', 'project', {})).status).toBe(404);
    expect((await request('GET', 'saves/0.1.0/a/b')).status).toBe(404);
    expect((await request('GET', 'project/0.1.0/a')).status).toBe(404);
    expect((await fetch(`${origin}/other`)).status).toBe(418);
  });
});
