import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseManifest } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { createGame } from '../src/create/create-game.js';
import {
  listAssets,
  checkFiles,
  PLATFORM_VERSION,
  readManifest,
} from '@boardgame-studio/studio-project';
import { createFolder } from '../../project/test/game-folder.js';

const read = (folder: string, file: string) => readFileSync(path.join(folder, file), 'utf8');

describe('createGame', () => {
  it('creates a plain folder with a complete game', () => {
    const folder = path.join(createFolder(), 'Čudna igra 2');
    const message = createGame(folder);
    expect(message).toContain('Created "Cudna igra 2"');
    expect(message).toContain('pnpm dev');
    const manifest = readManifest(folder);
    checkFiles(folder, manifest);
    expect(manifest).toMatchObject({
      name: 'Cudna igra 2',
      platform: `^${PLATFORM_VERSION}`,
      rules: 'core/src/rules/index.ts',
      clients: [{ name: 'HTML', kind: 'browser', module: 'client/dom/src/index.ts' }],
      assets: 'client/assets',
    });
    expect(Object.keys(listAssets({ folder, manifest, plugins: [] }))).toContain('die-6');
    // The core, and a client that needs only its types.
    expect(JSON.parse(read(folder, 'core/package.json'))).toMatchObject({ name: 'cudna-igra-2' });
    expect(JSON.parse(read(folder, 'client/dom/package.json'))).toMatchObject({
      name: 'cudna-igra-2-dom',
      dependencies: { 'cudna-igra-2': 'workspace:*' },
    });
    expect(read(folder, 'core/src/rules/index.ts')).toContain("id: 'cudna-igra-2'");
    expect(JSON.parse(read(folder, 'game.json'))).toMatchObject({
      manifestVersion: 2,
      id: 'cudna-igra-2',
    });
    expect(read(folder, 'client/dom/src/board.ts')).toContain("from 'cudna-igra-2/rules'");
    expect(read(folder, 'client/dom/test/renderer.test.ts')).not.toContain('my-game');
    expect(read(folder, 'pnpm-workspace.yaml')).toContain('client/*');
    expect(read(folder, '.gitignore')).toContain('.bgs/');
    expect(existsSync(path.join(folder, 'gitignore'))).toBe(false);
    expect(existsSync(path.join(folder, '.git'))).toBe(false);
  });

  it('adds a Pixi client to a new game, or to one that exists', () => {
    const repository = createFolder();
    const fresh = path.join(repository, 'fresh');
    expect(createGame(fresh, { client: 'pixi' })).toContain('Added the client "Pixi"');
    expect(readManifest(fresh).clients.map(({ name }) => name)).toEqual(['HTML', 'Pixi']);

    const later = path.join(repository, 'later');
    createGame(later);
    const message = createGame(later, { client: 'pixi' });
    expect(message).toContain('Added the client "Pixi" in client/pixi');
    expect(message).toContain('pnpm install');
    expect(readManifest(later).clients).toContainEqual({
      name: 'Pixi',
      kind: 'browser',
      module: 'client/pixi/src/index.ts',
    });
    checkFiles(later, readManifest(later));
    expect(JSON.parse(read(later, 'client/pixi/package.json'))).toMatchObject({
      name: 'later-pixi',
      dependencies: { later: 'workspace:*', 'pixi.js': expect.any(String) as unknown },
    });
    expect(read(later, 'client/pixi/src/board.ts')).toContain("from 'later/rules'");

    expect(() => createGame(later, { client: 'pixi' })).toThrow('exists already');
    expect(() => createGame(later, { client: 'three' })).toThrow('Choose one of: pixi');
  });

  it('uses any name', () => {
    const folder = path.join(createFolder(), 'game');
    createGame(folder, { name: 'Say "$&" 🎲' });
    const parsed = parseManifest(JSON.parse(read(folder, 'game.json')));
    expect(parsed).toMatchObject({ ok: true });
    expect(readManifest(folder).name).toBe('Say "$&" 🎲');
  });

  it('can start a git repository, but not inside of another one', () => {
    const repository = path.join(createFolder(), 'games');
    createGame(repository, { git: true });
    expect(existsSync(path.join(repository, '.git'))).toBe(true);
    const second = path.join(repository, 'second');
    expect(createGame(second, { git: true })).toContain('already in a git repository');
    expect(existsSync(path.join(second, '.git'))).toBe(false);
  });

  it('can add a game to a repository with other games', () => {
    const repository = createFolder();
    execFileSync('git', ['-C', repository, 'init', '-q']);
    writeFileSync(path.join(repository, 'pnpm-workspace.yaml'), 'packages: [games/*]');
    createGame(path.join(repository, 'games/one'));
    const message = createGame(path.join(repository, 'games/two'));
    expect(message).toContain('is a pnpm workspace');
    expect(readManifest(path.join(repository, 'games/two')).name).toBe('Two');
  });

  it('never changes a folder with files', () => {
    const folder = createFolder();
    writeFileSync(path.join(folder, 'notes.md'), 'mine');
    expect(() => createGame(folder)).toThrow('is not empty');
    mkdirSync(path.join(folder, '123'));
    expect(() => createGame(path.join(folder, '123'))).toThrow('needs at least one letter');
  });
});
