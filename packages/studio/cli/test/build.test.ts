import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BUNDLE_MANIFEST, parseBundleManifest } from '@boardgame-studio/sdk';
import {
  describeGame,
  findGames,
  isBundle,
  isGame,
  readBundle,
} from '@boardgame-studio/studio-project';
import { buildGame } from '../src/build/build-game.js';
import { loadBundle } from '../src/build/load-bundle.js';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

const TIMEOUT = { timeout: 60_000 };

/** The import lines of a module. */
const importsOf = (file: string) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => /^import\b/.test(line));

describe('bgs build', () => {
  it('writes a bundle that a host can load and play', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('gem-rivals', folder);
    const lines: string[] = [];
    const built = await buildGame(folder, { log: (line) => lines.push(line) });

    expect(built.folder).toBe(path.join(folder, '.bgs/bundle'));
    expect(built.name).toMatch(/^gem-rivals@1\+[A-Za-z0-9]{12}$/);
    expect(lines.at(-1)).toMatch(/^Played a match of \d+ moves to its end\.$/);
    const json: unknown = JSON.parse(
      readFileSync(path.join(built.folder, BUNDLE_MANIFEST), 'utf8'),
    );
    expect(parseBundleManifest(json)).toMatchObject({ ok: true });
    const { manifest } = built;
    expect(manifest).toMatchObject({
      id: 'gem-rivals',
      players: { min: 2, max: 2 },
      rules: 'rules.js',
      agents: 'agents.js',
      clients: [
        { name: 'HTML', kind: 'browser', entry: 'clients/html/index.js' },
        { name: 'Pixi', kind: 'browser', entry: 'clients/pixi/index.js' },
      ],
    });
    expect(manifest.assets.board).toBe('assets/board.svg');
    // The rules hold everything, and the agents share them.
    expect(importsOf(path.join(built.folder, 'rules.js'))).toEqual([]);
    expect(importsOf(path.join(built.folder, 'agents.js'))).toEqual([
      expect.stringMatching(/ from "\.\/rules\.js";$/),
    ]);

    const loaded = await loadBundle(built.folder);
    expect(loaded.game.id).toBe('gem-rivals');
    expect([...loaded.agents.keys()].length).toBeGreaterThan(0);
  });

  it('gives the same bytes for the same sources', TIMEOUT, async () => {
    const folder = createFolder();
    copyGame('tic-tac-toe', folder);
    const first = await buildGame(folder);
    const second = await buildGame(folder, { out: path.join(createFolder(), 'bundle') });
    expect(second.manifest).toEqual(first.manifest);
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
      /"core\/src\/rules\/index\.ts" uses "fetch"\. Rules and agents run in a sandbox/,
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
