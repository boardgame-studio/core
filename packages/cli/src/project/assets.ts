import { globSync } from 'node:fs';
import path from 'node:path';
import { findAssets, PlatformError } from '@boardgame-studio/game-sdk';
import { Problem } from '../problem.js';
import type { Project } from './read-project.js';

/** Returns the path of each asset in the game folder by its ID. */
export function listAssets({ folder, manifest }: Project): Readonly<Record<string, string>> {
  if (manifest.assets === undefined) return {};
  const files = globSync(`${manifest.assets}/**/*`, { cwd: folder, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .map((file) => file.split(path.sep).join('/'))
    .sort();
  try {
    return findAssets(manifest, files);
  } catch (error) {
    if (error instanceof PlatformError) throw new Problem(error.message);
    throw error;
  }
}
