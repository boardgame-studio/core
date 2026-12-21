/**
 * Writes the platform version into the files that name the platform they need: the `plugin.json`
 * of each plugin and the `game.json` of each test game, the version of the engine, and the
 * example plugin of docs/PLUGINS.md. `pnpm version-packages` runs it after
 * Changesets has given the packages their new version (#1).
 */
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const { version } = JSON.parse(readFileSync(path.join(root, 'packages/sdk/package.json'), 'utf8'));
const range = `^${version}`;

function update(file, change) {
  const full = path.join(root, file);
  const text = readFileSync(full, 'utf8');
  const next = change(text);
  if (next !== text) {
    writeFileSync(full, next);
    console.log(`${file}: ${version}`);
  }
}

const platform = (text) => text.replace(/("platform":\s*)"[^"]*"/, `$1"${range}"`);
for (const file of globSync(['plugins/*/plugin.json', 'fixtures/games/*/game.json'], {
  cwd: root,
})) {
  update(file, platform);
}
// The engine runs where it cannot read its package.json, so it names its version in its code.
update('packages/core/engine/src/saved-match.ts', (text) =>
  text.replace(/(export const ENGINE_VERSION = )'[^']*'/, `$1'${version}'`),
);
// The example plugin of the docs, which designers copy and a test checks.
update('docs/PLUGINS.md', (text) =>
  platform(text).replaceAll(/("@boardgame-studio\/[a-z-]+":\s*)"\^[^"]*"/g, `$1"${range}"`),
);
