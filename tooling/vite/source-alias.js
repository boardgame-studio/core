import { existsSync } from 'node:fs';
import path from 'node:path';
import { listPackages } from '../workspace.js';

const root = path.resolve(import.meta.dirname, '../..');

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/**
 * Uses the source of our packages and of the example games (not of the apps), so that an old build cannot hide a problem. Each export of a
 * package leads to `src/<export>/index.ts`, and the main export to `src/index.ts`, when the file
 * exists. The packages come from the workspace, so their folders do not matter.
 */
export function createSourceAlias(base = root) {
  return listPackages(base)
    .filter(
      ({ name, folder }) =>
        (name.startsWith('@boardgame-studio/') && !folder.startsWith('apps/')) ||
        folder.startsWith('packages/game-examples/'),
    )
    .flatMap(({ name, folder, exports }) =>
      Object.keys(exports ?? { '.': null }).flatMap((key) => {
        const entry = key === '.' ? 'src/index.ts' : `src/${key.slice(2)}/index.ts`;
        const file = path.join(base, folder, entry);
        if (!existsSync(file)) return [];
        const specifier = key === '.' ? name : `${name}/${key.slice(2)}`;
        return [{ find: new RegExp(`^${escape(specifier)}$`), replacement: file }];
      }),
    );
}

export const sourceAlias = createSourceAlias();
