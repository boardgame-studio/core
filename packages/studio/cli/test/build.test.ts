import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLE_MANIFEST, parseBundleManifest } from '@boardgame-studio/sdk';
import {
  describeGame,
  findGames,
  hashBytes,
  isBundle,
  isGame,
  readBundle,
  toGameManifest,
} from '@boardgame-studio/studio-project';
import { buildGame } from '../src/build/build-game.js';
import type { BuildSource } from '../src/build/build-source.js';
import { loadBundle } from '../src/build/load-bundle.js';
import { createTaughtGame } from './add-tutorial.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

const TIMEOUT = { timeout: 60_000 };

/** The import lines of a module. */
const importsOf = (file: string) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => /^import\b/.test(line));

describe('bgs build', () => {
  it('builds the metrics of a game, and stops when one breaks', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    const file = path.join(folder, 'game.json');
    const json = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...json, metrics: 'core/src/metrics/index.ts' }));
    mkdirSync(path.join(folder, 'core/src/metrics'));
    const write = (measure: string) => {
      writeFileSync(
        path.join(folder, 'core/src/metrics/index.ts'),
        `import { defineMetrics } from '@boardgame-studio/sdk';
import { HOUSES_PER_PLAYER } from '../rules/index.js';
export default defineMetrics([{ id: 'goal', name: 'Goal', description: 'The goal.', measure: () => ${measure} }]);`,
      );
    };
    await expect(buildGame(folder)).rejects.toThrow(/"metrics" is "core\/src\/metrics/);
    write('HOUSES_PER_PLAYER');
    const built = await buildGame(folder);
    expect(built.manifest.metrics).toBe('metrics.js');
    // It holds its own copy of what it uses, so it runs without the other modules.
    expect(importsOf(path.join(built.folder, 'metrics.js'))).toEqual([]);
    const { metrics } = await loadBundle(built.folder);
    expect(metrics.map(({ id }) => id)).toEqual(['goal']);

    // Node.js keeps a module that it has loaded, so this build goes to another place.
    write('NaN');
    await expect(buildGame(folder, { out: path.join(folder, '.bgs/other') })).rejects.toThrow(
      'The metric "goal" failed: it returned NaN',
    );
  });

  it('builds the tutorial, plays it, and stops when it breaks', TIMEOUT, async () => {
    const { folder, tutorial } = createTaughtGame();
    const lines: string[] = [];
    const built = await buildGame(folder, { log: (line) => lines.push(line) });
    expect(lines.slice(-2)).toEqual([
      'Playing the tutorial…',
      'Played a match of 5 moves to its end.',
    ]);
    expect(built.manifest.tutorial).toBe('tutorial.js');
    expect(toGameManifest(readBundle(built.folder)).tutorial).toBe('tutorial.js');
    expect(importsOf(path.join(built.folder, 'tutorial.js'))).toEqual([]);
    expect((await loadBundle(built.folder)).tutorial?.plan.steps).toHaveLength(3);

    const text = readFileSync(tutorial, 'utf8');
    writeFileSync(tutorial, text.replace("title: 'A corner'", "title: ''"));
    await expect(buildGame(folder, { out: path.join(folder, '.bgs/other') })).rejects.toThrow(
      'Step 1 needs "title"',
    );
  });

  it('writes a bundle that a host can load and play', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    const lines: string[] = [];
    const built = await buildGame(folder, { log: (line) => lines.push(line) });

    expect(built.folder).toBe(path.join(folder, '.bgs/0.0.0/build'));
    expect(built.name).toMatch(/^oware@1\+[A-Za-z0-9]{12}$/);
    expect(lines.at(-1)).toMatch(/^Played a match of \d+ moves to its end\.$/);
    const json: unknown = JSON.parse(
      readFileSync(path.join(built.folder, BUNDLE_MANIFEST), 'utf8'),
    );
    expect(parseBundleManifest(json)).toMatchObject({ ok: true });
    const { manifest } = built;
    expect(manifest).toMatchObject({
      id: 'oware',
      players: { min: 2, max: 2 },
      rules: 'rules.js',
      bots: 'bots.js',
      clients: [
        { name: 'HTML', kind: 'browser', entry: 'clients/html/index.js' },
        { name: 'Pixi', kind: 'browser', entry: 'clients/pixi/index.js' },
      ],
    });
    expect(manifest.assets.board).toBe('assets/board.svg');
    // The rules hold everything, and the bots share them.
    expect(importsOf(path.join(built.folder, 'rules.js'))).toEqual([]);
    expect(importsOf(path.join(built.folder, 'bots.js'))).toEqual([
      expect.stringMatching(/ from "\.\/rules\.js";$/),
    ]);

    const loaded = await loadBundle(built.folder);
    expect(loaded.game.id).toBe('oware');
    expect([...loaded.bots.keys()].length).toBeGreaterThan(0);
  });

  it('names an asset that is too large for a phone', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    const file = path.join(folder, 'game.json');
    const json = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
    writeFileSync(file, JSON.stringify({ ...json, assets: 'assets' }));
    mkdirSync(path.join(folder, 'assets'), { recursive: true });
    writeFileSync(path.join(folder, 'assets/song.wav'), Buffer.alloc(6_000_000));
    writeFileSync(path.join(folder, 'assets/card.ogg'), Buffer.alloc(1000));
    const lines: string[] = [];
    await buildGame(folder, { log: (line) => lines.push(line) });
    expect(lines.filter((line) => line.includes('MB'))).toEqual([
      'Note: assets/song.wav has 6.0 MB, and every player loads it. Save the sound as .mp3 or .ogg to make it about ten times smaller.',
    ]);
  });

  it('gives the same bytes for the same sources', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const first = await buildGame(folder);
    const second = await buildGame(folder, { out: path.join(createFolder(), 'bundle') });
    expect(second.manifest).toEqual(first.manifest);
  });

  it('runs no configuration of PostCSS, in the folder or above it', TIMEOUT, async () => {
    const parent = createFolder();
    const folder = path.join(parent, 'game');
    copyGame('tic-tac-toe', folder);
    for (const place of [parent, folder]) {
      writeFileSync(
        path.join(place, 'postcss.config.mjs'),
        `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(path.join(place, 'ran'))}, ''); export default {};`,
      );
      await buildGame(folder);
      expect(existsSync(path.join(place, 'ran'))).toBe(false);
    }
  });

  it('builds a game that is all in the standard places', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    const file = path.join(folder, 'game.json');
    const { rules, clients, bots, metrics, assets, guides, ...short } = JSON.parse(
      readFileSync(file, 'utf8'),
    ) as Record<string, unknown>;
    expect([rules, clients, bots, assets, guides].every(Boolean)).toBe(true);
    const write = (changes: object = {}) => {
      writeFileSync(file, JSON.stringify({ ...short, manifestVersion: 4, ...changes }));
    };
    write();
    mkdirSync(path.join(folder, 'client/terminal/src'), { recursive: true });
    writeFileSync(
      path.join(folder, 'client/terminal/src/index.ts'),
      `import { defineRenderer } from '@boardgame-studio/renderer-protocol';
export default defineRenderer({ start: () => Promise.resolve({ stop: () => Promise.resolve() }) });`,
    );
    mkdirSync(path.join(folder, 'docs/guides'));
    writeFileSync(path.join(folder, 'docs/guides/aid.md'), '# Player aid\n');
    writeFileSync(path.join(folder, 'docs/guides/rules.md'), '# The rules\n');
    writeFileSync(
      path.join(folder, 'client/assets/cover.png'),
      Buffer.from('89504e470d0a1a0a', 'hex'),
    );
    const lines: string[] = [];
    const built = await buildGame(folder, { log: (line) => lines.push(line) });
    expect(lines[0]).toMatch(/^Found: rules, bots, .*cover, clients "HTML", .*"The rules"/);
    expect(built.manifest).toMatchObject({
      bundleVersion: 3,
      clients: [
        { name: 'HTML', kind: 'browser', entry: 'clients/html/index.js' },
        { name: 'Pixi', kind: 'browser', entry: 'clients/pixi/index.js' },
        { name: 'Terminal', kind: 'terminal', entry: 'clients/terminal/index.js' },
      ],
      bots: 'bots.js',
      cover: 'assets/cover.png',
      background: null,
      guides: [{ title: 'The rules' }, { title: 'Player aid' }],
    });
    expect(metrics === undefined).toBe(built.manifest.metrics === undefined);
    const source = JSON.parse(
      readFileSync(path.join(folder, '.bgs/0.0.0/build-source.json'), 'utf8'),
    ) as BuildSource;
    expect(source.folders).toEqual(expect.arrayContaining(['client/assets', 'docs/guides']));

    // The same files with another description are another build.
    expect(lines).toContainEqual(expect.stringContaining('The game has no version.'));
    const colors = ['Red', 'Blue', 'Green', 'Gray'].map((name) => ({
      id: name.toLowerCase(),
      name,
      value: '#123456',
    }));
    write({ description: 'Another text.', version: '1.2.0', colors });
    const other = await buildGame(folder, { out: path.join(createFolder(), 'bundle') });
    expect(other.name).toMatch(/^oware@1\.2\.0\+/);
    expect(toGameManifest(readBundle(other.folder)).version).toBe('1.2.0');
    expect(toGameManifest(readBundle(other.folder)).colors).toEqual(colors);
    expect(other.manifest.files).toEqual(built.manifest.files);
    expect(other.manifest.contentHash).not.toBe(built.manifest.contentHash);

    mkdirSync(path.join(folder, 'client/hex-view'));
    await expect(buildGame(folder)).rejects.toThrow('client/hex-view has no src/index.ts');
  });

  it('still opens a bundle of version 2', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { folder: out } = await buildGame(folder);
    const file = path.join(out, BUNDLE_MANIFEST);
    const { cover, background, ...old } = JSON.parse(readFileSync(file, 'utf8')) as Record<
      string,
      unknown
    >;
    expect([cover, background]).toEqual([null, null]);
    const contentHash = hashBytes(JSON.stringify(old.files));
    writeFileSync(file, JSON.stringify({ ...old, bundleVersion: 2, contentHash }));
    expect(readBundle(out).manifest).toMatchObject({ bundleVersion: 3, contentHash });
    writeFileSync(file, JSON.stringify({ ...old, bundleVersion: 3, cover, background, name: 'X' }));
    expect(() => readBundle(out)).toThrow('does not fit its content');
  });

  it('says which source files it used, beside the bundle', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('oware', folder);
    const readSource = () =>
      JSON.parse(
        readFileSync(path.join(folder, '.bgs/0.0.0/build-source.json'), 'utf8'),
      ) as BuildSource;
    mkdirSync(path.join(folder, 'core/test'), { recursive: true });
    writeFileSync(path.join(folder, 'core/test/rules.test.ts'), '// A test.\n');
    const first = await buildGame(folder);
    const source = readSource();

    expect(source).toMatchObject({ version: 1, contentHash: first.manifest.contentHash });
    const names = Object.keys(source.files);
    const { rules, assets } = JSON.parse(readFileSync(path.join(folder, 'game.json'), 'utf8')) as {
      rules: string;
      assets: string;
    };
    expect(names).toEqual(expect.arrayContaining(['game.json', path.posix.normalize(rules)]));
    expect(source.folders).toEqual([assets]);
    expect(names.some((name) => name.startsWith(`${assets}/`))).toBe(true);
    expect(names.some((name) => name.startsWith('client/'))).toBe(true);
    // Not tests, installed packages or what is outside.
    expect(names.filter((name) => /test|node_modules|^\.|^\//.test(name))).toEqual([]);
    for (const [name, hash] of Object.entries(source.files)) {
      expect(hashBytes(readFileSync(path.join(folder, name)))).toBe(hash);
    }

    // The bundle does not show it, and another folder's bundle leaves it alone.
    expect(readBundle(first.folder).manifest).toEqual(first.manifest);
    appendFileSync(path.join(folder, rules), '\n// A comment.\n');
    await buildGame(folder, { out: path.join(createFolder(), 'bundle') });
    expect(readSource()).toEqual(source);
    const second = await buildGame(folder);
    expect(second.manifest).toEqual(first.manifest);
    expect(readSource().files[path.posix.normalize(rules)]).not.toBe(
      source.files[path.posix.normalize(rules)],
    );
  });

  it('builds a client for the terminal as one module', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { folder: out, manifest } = await buildGame(folder);
    const terminal = Object.keys(manifest.files).filter((file) =>
      file.startsWith('clients/terminal/'),
    );
    expect(terminal).toEqual(['clients/terminal/index.js']);
    expect(importsOf(path.join(out, 'clients/terminal/index.js'))).toEqual([]);
  });

  it('refuses a bundle whose file has changed', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { folder: out } = await buildGame(folder);
    appendFileSync(path.join(out, 'rules.js'), '\n// changed\n');
    expect(() => readBundle(out)).toThrow(
      'The file rules.js of the bundle has changed since it was built.',
    );
  });

  it('refuses a bundle with a file that its manifest does not list', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const { folder: out } = await buildGame(folder);
    writeFileSync(path.join(out, 'extra.js'), 'export {};');
    expect(() => readBundle(out)).toThrow('its manifest does not list: extra.js');
  });

  it(
    'is a game that the Studio finds, and keeps its saves apart from its files',
    TIMEOUT,
    async () => {
      const folder = createFolder();
      copyGame('tic-tac-toe', folder);
      const { folder: out, name } = await buildGame(folder);
      expect(isBundle(out)).toBe(true);
      expect(isBundle(folder)).toBe(false);
      expect(isGame(out)).toBe(true);
      expect(describeGame(out, 'tic-tac-toe')).toMatchObject({
        name: 'Tic-tac-toe',
        problem: null,
      });
      // The bundle is found only when it is the folder itself.
      expect(findGames(folder)).toEqual([folder]);
      mkdirSync(path.join(out, '.bgs/saves'), { recursive: true });
      writeFileSync(path.join(out, '.bgs/saves/first.json'), '{}');
      expect(readBundle(out).name).toBe(name);
    },
  );

  it('refuses rules that use the network, and names the file', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    appendFileSync(
      path.join(folder, 'core/src/rules/index.ts'),
      '\nexport const send = () => fetch("https://example.com");\n',
    );
    await expect(buildGame(folder)).rejects.toThrow(
      /"core\/src\/rules\/index\.ts" uses "fetch"\. Rules and bots run in a sandbox/,
    );
  });

  it('refuses rules that import Node.js', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const rules = path.join(folder, 'core/src/rules/index.ts');
    writeFileSync(
      rules,
      `import { readFileSync } from 'node:fs';\nexport const read = readFileSync;\n${readFileSync(rules, 'utf8')}`,
    );
    await expect(buildGame(folder)).rejects.toThrow(
      /"core\/src\/rules\/index\.ts" imports "node:fs" of Node\.js/,
    );
  });

  it('leaves a folder alone that is not a bundle', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const out = path.join(createFolder(), 'mine');
    mkdirSync(out);
    writeFileSync(path.join(out, 'notes.txt'), 'keep me');
    await expect(buildGame(folder, { out })).rejects.toThrow(
      'is not empty and is not a game bundle',
    );
    expect(existsSync(path.join(out, 'notes.txt'))).toBe(true);
  });
});
