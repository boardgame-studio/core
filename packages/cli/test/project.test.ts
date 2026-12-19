import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listAssets } from '../src/project/assets.js';
import { readProject } from '../src/project/read-project.js';
import { copyGame, createFolder, linkPlugin, writeJson } from './game-folder.js';

/** Changes one JSON file of a game. */
function change(file: string, changes: object): void {
  const content = JSON.parse(readFileSync(file, 'utf8')) as object;
  writeJson(file, { ...content, ...changes });
}

function createGame(name = 'hearts'): string {
  const folder = createFolder();
  copyGame(name, folder);
  return folder;
}

describe('readProject', () => {
  it('reads a plain folder without git', () => {
    const folder = createGame();
    expect(readProject(folder)).toMatchObject({ folder, manifest: { name: 'Hearts' } });
  });

  it('finds the dependencies of a repository with several games', () => {
    const repository = createFolder();
    for (const name of ['hearts', 'oware']) {
      mkdirSync(path.join(repository, 'games', name), { recursive: true });
    }
    copyGame('hearts', path.join(repository, 'games/hearts'), { modules: repository });
    expect(readProject(path.join(repository, 'games/hearts')).manifest.name).toBe('Hearts');
  });

  it('explains what is wrong', () => {
    const folder = createFolder();
    expect(() => readProject(path.join(folder, 'nothing'))).toThrow('does not exist');
    expect(() => readProject(folder)).toThrow('is not a game folder');
    writeFileSync(path.join(folder, 'game.json'), '{ "name": ');
    expect(() => readProject(folder)).toThrow('is not valid JSON');
    writeFileSync(path.join(folder, 'game.json'), '{ "name": "Pig" }');
    expect(() => readProject(folder)).toThrow(/has problems:[^]*description/);
  });

  it('names files that are missing', () => {
    const folder = createGame();
    change(path.join(folder, 'game.json'), { rules: 'src/rule.ts', assets: 'game.json' });
    expect(() => readProject(folder)).toThrow(
      /"rules" is "src\/rule.ts", but there is no such file[^]*"assets" is "game.json"/,
    );
  });

  it('names guides that are missing', () => {
    const folder = createGame();
    change(path.join(folder, 'game.json'), { guides: [{ title: 'Rules', file: 'docs/rules.md' }] });
    expect(() => readProject(folder)).toThrow('The guide "docs/rules.md" does not exist.');
  });

  it('refuses another version of the platform', () => {
    const folder = createGame();
    change(path.join(folder, 'game.json'), { platform: '^2.0.0' });
    expect(() => readProject(folder)).toThrow(
      '"Hearts" needs version ^2.0.0 of the platform, but this is version 0.0.0.',
    );
  });

  it('refuses a game without the SDK, or with another version of it', () => {
    const folder = createFolder();
    copyGame('oware', folder, { modules: createFolder() });
    expect(() => readProject(folder)).toThrow('has no @boardgame-studio/game-sdk');
    const sdk = path.join(folder, 'node_modules/@boardgame-studio/game-sdk');
    mkdirSync(sdk, { recursive: true });
    writeJson(path.join(sdk, 'package.json'), { version: '0.1.0' });
    expect(() => readProject(folder)).toThrow('uses version 0.1.0 of @boardgame-studio/game-sdk');
  });
});

describe('the plugins of a game', () => {
  const use = (folder: string, ...plugins: string[]) => {
    change(path.join(folder, 'game.json'), { plugins });
  };

  it('can be in another folder, and add assets', () => {
    const folder = createGame('oware');
    const plugin = linkPlugin(folder, 'my-cards', { 'assets/back.svg': '<svg/>' });
    change(path.join(plugin, 'plugin.json'), { assets: 'assets' });
    // A plugin that the game does not list has no effect.
    expect(readProject(folder).plugins).toEqual([]);
    use(folder, 'my-cards');
    const project = readProject(folder);
    expect(project.plugins).toMatchObject([
      { packageName: 'my-cards', folder: plugin, version: '1.2.0', manifest: { id: 'my-cards' } },
    ]);
    expect(listAssets(project)).toMatchObject({ 'my-cards:back': { path: 'assets/back.svg' } });
  });

  it('must be installed, and have a manifest', () => {
    const folder = createGame('oware');
    use(folder, 'my-cards');
    expect(() => readProject(folder)).toThrow(/"my-cards" is not installed[^]*pnpm add my-cards/);
    use(folder, '@boardgame-studio/game-sdk');
    expect(() => readProject(folder)).toThrow('has no plugin.json, so it is no plugin');
  });

  it('must fit to the platform and to each other', () => {
    const folder = createGame('oware');
    const plugin = linkPlugin(folder, 'my-cards', {});
    linkPlugin(folder, 'other-cards', {});
    use(folder, 'my-cards', 'other-cards');
    expect(readProject(folder).plugins).toHaveLength(2);
    change(path.join(plugin, 'plugin.json'), { id: 'other-cards' });
    expect(() => readProject(folder)).toThrow(
      'The plugins "my-cards" and "other-cards" have the same ID "other-cards".',
    );
    change(path.join(plugin, 'plugin.json'), { assets: 'images' });
    expect(() => readProject(folder)).toThrow('"assets" is "images", but there is no such folder.');
    change(path.join(plugin, 'plugin.json'), { platform: '^3.0.0' });
    expect(() => readProject(folder)).toThrow('"my-cards" needs version ^3.0.0 of the platform');
    change(path.join(plugin, 'plugin.json'), { id: 'My cards' });
    expect(() => readProject(folder)).toThrow(/plugin\.json has problems:[^]*at id/);
  });
});

describe('listAssets', () => {
  it('finds files in all folders', () => {
    const folder = createGame('ne-ljuti-se-covece');
    mkdirSync(path.join(folder, 'assets/sounds'));
    writeFileSync(path.join(folder, 'assets/sounds/card drop.mp3'), '');
    writeFileSync(path.join(folder, 'assets/.DS_Store'), '');
    expect(listAssets(readProject(folder))).toMatchObject({
      'die-1': { plugin: null, path: 'assets/die-1.svg' },
      'sounds/card drop': { plugin: null, path: 'assets/sounds/card drop.mp3' },
    });
    expect(Object.keys(listAssets(readProject(folder)))).toHaveLength(7);
    writeFileSync(path.join(folder, 'assets/die-1.png'), '');
    expect(() => listAssets(readProject(folder))).toThrow('have the same asset ID');
  });

  it('is empty without an assets folder', () => {
    expect(listAssets(readProject(createGame('oware')))).toEqual({});
  });
});
