import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { copyGame, createFolder } from '../../project/test/game-folder.js';

/** Makes a copy of Tic-tac-toe with a tutorial in its standard place. */
export function createTaughtGame(): { readonly folder: string; readonly tutorial: string } {
  const folder = createFolder();
  copyGame('tic-tac-toe', folder);
  const manifest = path.join(folder, 'game.json');
  const json = JSON.parse(readFileSync(manifest, 'utf8')) as Record<string, unknown>;
  writeFileSync(manifest, JSON.stringify({ ...json, manifestVersion: 4 }));
  const tutorial = path.join(folder, 'core/src/tutorial/index.ts');
  mkdirSync(path.dirname(tutorial));
  const source = readFileSync(path.join(import.meta.dirname, 'games/marks-tutorial.ts'), 'utf8');
  writeFileSync(
    tutorial,
    source.replace('@boardgame-studio/core-test-games/marks', '../rules/index.js'),
  );
  return { folder, tutorial };
}
