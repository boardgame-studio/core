import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { listAssets } from '../src/project/assets.js';
import { readProject } from '../src/project/read-project.js';
import { copyGame, createFolder, writeJson } from './game-folder.js';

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

  it('suggests the games in other folders', () => {
    const repository = createFolder();
    for (const name of ['oware', 'hearts']) {
      mkdirSync(path.join(repository, 'games', name), { recursive: true });
      writeFileSync(path.join(repository, 'games', name, 'game.json'), '{}');
    }
    expect(() => readProject(repository)).toThrow(/bgs dev games.hearts\n {2}bgs dev games.oware/);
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

describe('listAssets', () => {
  it('finds files in all folders', () => {
    const folder = createGame();
    mkdirSync(path.join(folder, 'assets/sounds'));
    writeFileSync(path.join(folder, 'assets/sounds/card drop.mp3'), '');
    writeFileSync(path.join(folder, 'assets/.DS_Store'), '');
    expect(listAssets(readProject(folder))).toEqual({
      'card-back': 'assets/card-back.svg',
      'sounds/card drop': 'assets/sounds/card drop.mp3',
    });
    writeFileSync(path.join(folder, 'assets/card-back.png'), '');
    expect(() => listAssets(readProject(folder))).toThrow('have the same asset ID');
  });

  it('is empty without an assets folder', () => {
    expect(listAssets(readProject(createGame('oware')))).toEqual({});
  });
});
