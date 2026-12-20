/**
 * The test games in `fixtures/games` are frozen copies of reference games (#278). While the games
 * still live in this repository, each copy must match its game, so that the tests of the Studio
 * play the games that designers see. After the split, the games repository has no copy here, and
 * this test has nothing to compare.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(import.meta.dirname, '..');
const fixtures = path.join(root, 'fixtures/games');
const names = readdirSync(fixtures).sort();

const list = (folder, prefix = '') =>
  readdirSync(path.join(folder, prefix), { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(prefix, entry.name);
    return entry.isDirectory() ? list(folder, file) : [file];
  });

describe.skipIf(!existsSync(path.join(root, 'games')))('the test games', () => {
  it.each(names)('%s matches its reference game', (name) => {
    for (const file of list(path.join(fixtures, name))) {
      const game = path.join(root, 'games', name, file);
      expect(existsSync(game), file).toBe(true);
      expect(readFileSync(path.join(fixtures, name, file), 'utf8'), file).toBe(
        readFileSync(game, 'utf8'),
      );
    }
  });
});
