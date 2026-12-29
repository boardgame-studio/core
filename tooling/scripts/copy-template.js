/**
 * Copies the templates for new games and clients into the CLI, so that `bgs create` works without a
 * network, and the guides, so that every game has those of its own version.
 */
import { cpSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../..');
const target = path.join(root, 'packages/studio/cli/template');
const ignored = new Set(['node_modules', 'dist', '.bgs']);

rmSync(target, { recursive: true, force: true });
cpSync(path.join(root, 'templates'), target, {
  recursive: true,
  filter: (source) => !ignored.has(path.basename(source)),
});
// npm does not publish files with the name .gitignore.
renameSync(path.join(target, 'game/.gitignore'), path.join(target, 'game/gitignore'));

const guides = path.join(root, 'packages/studio/cli/guides');
rmSync(guides, { recursive: true, force: true });
mkdirSync(guides);
for (const name of ['GAME_SDK.md', 'CLIENTS.md', 'PLUGINS.md', 'ACCESSIBILITY.md']) {
  cpSync(path.join(root, 'docs', name), path.join(guides, name));
}
