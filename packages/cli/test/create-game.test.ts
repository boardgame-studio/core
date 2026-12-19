import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseManifest } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import { createGame } from '../src/create/create-game.js';
import { listAssets } from '../src/project/assets.js';
import { checkFiles, readManifest } from '../src/project/read-project.js';
import { createFolder } from './game-folder.js';

const read = (folder: string, file: string) => readFileSync(path.join(folder, file), 'utf8');

describe('createGame', () => {
  it('creates a plain folder with a complete game', () => {
    const folder = path.join(createFolder(), 'Čudna igra 2');
    const message = createGame(folder);
    expect(message).toContain('Created "Cudna igra 2"');
    expect(message).toContain('pnpm dev');
    const core = path.join(folder, 'core');
    const manifest = readManifest(core);
    checkFiles(core, manifest);
    expect(manifest).toMatchObject({
      name: 'Cudna igra 2',
      platform: '^0.0.0',
      renderers: [{ name: 'Table', kind: 'browser', package: 'cudna-igra-2-renderer' }],
    });
    expect(Object.keys(listAssets({ folder: core, manifest, plugins: [] }))).toContain('die-6');
    // Two packages: the core, and a renderer that needs only its types.
    expect(JSON.parse(read(folder, 'package.json'))).toMatchObject({
      dependencies: { 'cudna-igra-2': 'workspace:*', 'cudna-igra-2-renderer': 'workspace:*' },
    });
    expect(JSON.parse(read(folder, 'core/package.json'))).toMatchObject({ name: 'cudna-igra-2' });
    expect(JSON.parse(read(folder, 'renderer/package.json'))).toMatchObject({
      name: 'cudna-igra-2-renderer',
      dependencies: { 'cudna-igra-2': 'workspace:*' },
    });
    expect(read(folder, 'core/src/rules/index.ts')).toContain("id: 'cudna-igra-2'");
    expect(read(folder, 'renderer/src/adapter.ts')).toContain("from 'cudna-igra-2/rules'");
    expect(read(folder, 'renderer/src/adapter.ts')).not.toContain('my-game');
    expect(read(folder, '.gitignore')).toContain('.bgs/');
    expect(existsSync(path.join(folder, 'gitignore'))).toBe(false);
    expect(existsSync(path.join(folder, '.git'))).toBe(false);
  });

  it('uses any name', () => {
    const folder = path.join(createFolder(), 'game');
    createGame(folder, { name: 'Say "$&" 🎲' });
    const parsed = parseManifest(JSON.parse(read(folder, 'core/game.json')));
    expect(parsed).toMatchObject({ ok: true });
    expect(readManifest(path.join(folder, 'core')).name).toBe('Say "$&" 🎲');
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
    expect(readManifest(path.join(repository, 'games/two/core')).name).toBe('Two');
  });

  it('never changes a folder with files', () => {
    const folder = createFolder();
    writeFileSync(path.join(folder, 'notes.md'), 'mine');
    expect(() => createGame(folder)).toThrow('is not empty');
    mkdirSync(path.join(folder, '123'));
    expect(() => createGame(path.join(folder, '123'))).toThrow('needs at least one letter');
  });
});
