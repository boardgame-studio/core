import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { parseReport, type SimulationReport } from '@boardgame-studio/runtime-batch';
import { SettingsStore } from '@boardgame-studio/studio-project';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { run } from '../src/run.js';
import { ReportStore } from '../src/simulate/reports.js';
import { simulateGame } from '../src/simulate/simulate-game.js';
import { keepUploadKey } from '../src/upload/login.js';
import { addressOf, findPlatform, uploadReport } from '../src/upload/platform.js';
import { findReport } from '../src/upload/upload.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

const KEY = `bgs_upload_${'ab12'.repeat(16)}`;
const TIMEOUT = { timeout: 60_000 };
const PAGE = '/ana/tic-tac-toe/simulation-lab/1';

let game: string;
let report: SimulationReport;
let answer: { status: number; body: unknown; headers?: Record<string, string> };
let asked: { url: string | undefined; authorization: string | undefined; body: string }[];

const server = createServer((request, response) => {
  void text(request).then((body) => {
    asked.push({ url: request.url, authorization: request.headers.authorization, body });
    response.writeHead(answer.status, answer.headers);
    response.end(typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body));
  });
});

beforeAll(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  game = mkdtempSync(path.join(tmpdir(), 'bgs-upload-'));
  copyGame('tic-tac-toe', game);
  ({ report } = await simulateGame(game, { matches: 3, name: 'first', workers: 1 }));
  return () => {
    server.close();
    rmSync(game, { recursive: true, force: true });
  };
}, 60_000);

const address = () => `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
const store = (values: Record<string, string> = {}, home = createFolder()) =>
  new SettingsStore(home, values);

beforeEach(() => {
  asked = [];
  answer = { status: 201, body: { page: PAGE, release: 1, created: true } };
  vi.stubEnv('BGS_HOME', createFolder());
  vi.stubEnv('BGS_UPLOAD_KEY', KEY);
  vi.stubEnv('BGS_PLATFORM_URL', address());
});
afterEach(() => {
  process.exitCode = undefined;
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const messageOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 'It worked.',
    (error: unknown) => String(error),
  );

describe('the platform for uploads', () => {
  it('has a default address, and only takes a safe one', () => {
    expect(addressOf(store())).toBe('https://cardboardgames.dev');
    const at = (url: string) => addressOf(store({ BGS_PLATFORM_URL: url }));
    expect(at('https://test.example/')).toBe('https://test.example');
    expect(at('http://localhost:8788')).toBe('http://localhost:8788');
    expect(() => at('http://test.example')).toThrow(/needs an address with https/);
    expect(() => at('test.example')).toThrow(/needs an address with https/);
  });

  it('needs a key, and never shows a wrong one', () => {
    expect(() => findPlatform(store())).toThrow(
      /Make one at https:\/\/cardboardgames\.dev\/settings, then run: bgs login --upload-key/,
    );
    const wrong = () => findPlatform(store({ BGS_UPLOAD_KEY: 'sk-secret' }));
    expect(wrong).toThrow('BGS_UPLOAD_KEY in the environment is not an upload key.');
    expect(findPlatform(store({ BGS_UPLOAD_KEY: KEY })).key).toBe(KEY);
  });

  it('gets the report as it is, and says why it refuses one', async () => {
    const platform = { url: address(), key: KEY };
    expect(await uploadReport(platform, report)).toEqual({
      page: `${address()}${PAGE}`,
      release: 1,
      created: true,
    });
    expect(asked).toMatchObject([
      { url: '/api/uploads/simulations', authorization: `Bearer ${KEY}` },
    ]);
    expect(parseReport(JSON.parse(asked[0]?.body ?? ''))).toEqual(report);

    answer = { status: 404, body: { error: 'You have no game "tic-tac-toe" here.' } };
    expect(await messageOf(uploadReport(platform, report))).toContain(
      `${address()} says: You have no game`,
    );
    answer = { status: 200, body: '<html></html>' };
    expect(await messageOf(uploadReport(platform, report))).toContain('not from the platform');
    // Nobody can send the key on to another address.
    answer = { status: 307, body: '', headers: { location: '/elsewhere' } };
    expect(await messageOf(uploadReport(platform, report))).toContain('(307)');
    expect(asked.map(({ url }) => url)).not.toContain('/elsewhere');
    const nowhere = { url: 'http://127.0.0.1:1', key: KEY };
    expect(await messageOf(uploadReport(nowhere, report))).toMatch(/cannot be reached\.$/);
  });
});

describe('bgs login --upload-key', () => {
  it('keeps the key where only the developer can read it', async () => {
    const home = createFolder();
    const settings = store({}, home);
    const question = vi.fn(() => Promise.resolve(` BGS_UPLOAD_KEY=${KEY}\n`));
    expect(await keepUploadKey(settings, question)).toMatch(/^Saved\. Now/);
    expect(question).toHaveBeenCalledWith(expect.stringContaining('/settings'));
    expect(findPlatform(settings).key).toBe(KEY);
    expect(statSync(path.join(home, '.env')).mode & 0o777).toBe(0o600);
    const other = store({ BGS_UPLOAD_KEY: KEY }, home);
    expect(await keepUploadKey(other, () => Promise.resolve(KEY))).toContain('that one wins');
  });

  it('refuses something else, and keeps the key from before', async () => {
    const settings = store();
    settings.setKey('BGS_UPLOAD_KEY', KEY);
    const message = await messageOf(keepUploadKey(settings, () => Promise.resolve('hunter2')));
    expect(message).toContain('not an upload key');
    expect(message).not.toContain('hunter2');
    expect(findPlatform(settings).key).toBe(KEY);
  });
});

describe('bgs upload', () => {
  it('finds a report by name, by file, or the newest', TIMEOUT, async () => {
    expect((await findReport(game, 'first')).report).toEqual(report);
    const file = path.join(game, '.bgs/reports/first.json');
    expect((await findReport('.', file)).report).toEqual(report);
    const reports = new ReportStore(game);
    await reports.write('second', { ...report, cancelled: true });
    expect((await findReport(game, undefined)).name).toBe('second');
    await reports.delete('second');
    await expect(findReport(game, 'third')).rejects.toThrow('The latest are: "first".');
    await expect(findReport(createFolder(), undefined)).rejects.toThrow(/Run bgs simulate first/);
  });

  it('says where the result is', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const file = path.join(game, '.bgs/reports/first.json');
    await run(['upload', file]);
    expect(log.mock.lastCall?.[0]).toBe(`Uploaded: ${address()}${PAGE}`);
    answer = { status: 200, body: { page: PAGE, release: null, created: false } };
    await run(['upload', file]);
    expect(log.mock.lastCall?.[0]).toMatch(
      /has this result already: .*\n.*not have this build yet/,
    );
    expect(JSON.stringify(log.mock.calls)).not.toContain(KEY);
  });
});

describe('bgs build --upload', () => {
  it('sends the build and its source, and nothing that is private', TIMEOUT, async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { id, name, description, platform } = JSON.parse(
      readFileSync(path.join(folder, 'game.json'), 'utf8'),
    ) as Record<string, unknown>;
    writeFileSync(
      path.join(folder, 'game.json'),
      JSON.stringify({ manifestVersion: 4, id, name, description, platform }),
    );
    const write = (file: string, content: string) => {
      mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
      writeFileSync(path.join(folder, file), content);
    };
    write('.env', 'SECRET=1');
    write('core/.env', 'SECRET=1');
    write('core/node_modules/other/index.js', '');
    write('core/test/more.test.ts', '');
    write('README.md', '# Tic-tac-toe');
    write('tsconfig.base.json', '{}');
    for (const file of ['pnpm-lock.yaml', 'vitest.config.ts', 'tooling/art.mjs']) write(file, '');
    // The build uses a file from a place of its own, but not the one beside it.
    write('shared/words.ts', 'export const word = 1;');
    write('shared/notes.txt', 'Not for the platform');
    const rules = path.join(folder, 'core/src/rules/index.ts');
    writeFileSync(
      rules,
      `import { word } from '../../../shared/words.js';\n${readFileSync(rules, 'utf8')}\nexport const used = word;\n`,
    );
    symlinkSync(path.join(game, 'game.json'), path.join(folder, 'link.json'));
    const page = '/ana/tic-tac-toe/builds';
    answer = { status: 201, body: { page, build: { version: '1.0.0' }, created: true } };
    await run(['build', folder, '--upload', '--major']);
    expect(log.mock.lastCall?.[0]).toBe(
      `Uploaded Tic-tac-toe 1.0.0: ${address()}${page}\nNot a part of the game, so not sent: link.json, pnpm-lock.yaml, tooling/, vitest.config.ts\nOnly you see it until you release it there.`,
    );
    expect(asked).toMatchObject([{ url: '/api/uploads/builds', authorization: `Bearer ${KEY}` }]);
    const { files, source } = JSON.parse(asked[0]?.body ?? '') as Record<
      'files' | 'source',
      Record<string, string>
    >;
    const read = (text: string | undefined) =>
      JSON.parse(Buffer.from(text ?? '', 'base64').toString()) as unknown;
    expect(read(files['manifest.json'])).toMatchObject({ version: '1.0.0' });
    expect(read(source['game.json'])).toMatchObject({ version: '1.0.0' });
    expect(Object.keys(files)).toContain('rules.js');
    for (const file of [
      ...['core/src/rules/index.ts', 'core/test/more.test.ts', 'shared/words.ts'],
      ...['README.md', 'tsconfig.base.json'],
    ]) {
      expect(Object.keys(source)).toContain(file);
    }
    expect(
      Object.keys(source).filter((file) =>
        /(^|\/)\.|node_modules|link|lock|vitest|tooling|notes/.test(file),
      ),
    ).toEqual([]);

    answer = { status: 409, body: { error: 'Version 1.0.0 is here already.' } };
    expect(await messageOf(run(['build', folder, '--upload', '--keep']))).toMatch(
      /not uploaded\. .* says: Version 1\.0\.0 is here already\.\nIt is still on your computer/,
    );
  });

  it('notices a missing key before it builds or changes the version', async () => {
    vi.stubEnv('BGS_UPLOAD_KEY', '');
    const before = readFileSync(path.join(game, 'game.json'), 'utf8');
    await expect(run(['build', game, '--upload', '--patch'])).rejects.toThrow(/no upload key/);
    expect(readFileSync(path.join(game, 'game.json'), 'utf8')).toBe(before);
  });
});

describe('bgs simulate --upload', () => {
  it('sends the report, and keeps it when that fails', TIMEOUT, async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const simulate = (name: string) =>
      run(['simulate', game, '--matches', '2', '--workers', '1', '--name', name, '--upload']);
    await simulate('sent');
    expect(log.mock.lastCall?.[0]).toContain('Uploaded: ');
    expect(asked).toHaveLength(1);

    answer = { status: 401, body: { error: 'The upload key is not valid.' } };
    const message = await messageOf(simulate('kept'));
    const file = path.join(game, '.bgs/reports/kept.json');
    expect(message).toContain(`says: The upload key is not valid.\nIt is still on your computer.`);
    expect(message).toContain(`bgs upload "${file}"`);
    expect(parseReport(JSON.parse(readFileSync(file, 'utf8'))).matches).toHaveLength(2);
  });

  it('notices a missing key before it plays', async () => {
    vi.stubEnv('BGS_UPLOAD_KEY', '');
    const start = run(['simulate', game, '--name', 'never', '--upload']);
    await expect(start).rejects.toThrow(/There is no upload key/);
    expect(await new ReportStore(game).read('never')).toBeNull();
  });
});
