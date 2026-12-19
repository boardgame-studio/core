import { globSync } from 'node:fs';
import path from 'node:path';
import {
  findAssets,
  PlatformError,
  type GameManifest,
  type PluginManifest,
} from '@boardgame-studio/game-sdk';
import { Problem } from '../problem.js';
import type { InstalledPlugin } from './plugins.js';
import type { Project } from './read-project.js';

export interface AssetFile {
  /** The plugin that contains the file, or `null` for the game itself. */
  readonly plugin: InstalledPlugin | null;
  /** The path in the folder of the game or the plugin, with `/` on every system. */
  readonly path: string;
}

/** Returns each asset of the game and its plugins by its ID. */
export function listAssets({
  folder,
  manifest,
  plugins,
}: Pick<Project, 'folder' | 'manifest' | 'plugins'>): Readonly<Record<string, AssetFile>> {
  const own = findFiles(folder, manifest).map(([id, file]) => [id, { plugin: null, path: file }]);
  const others = plugins.flatMap((plugin) =>
    findFiles(plugin.folder, plugin.manifest).map(([id, file]) => [id, { plugin, path: file }]),
  );
  return Object.fromEntries([...own, ...others]) as Record<string, AssetFile>;
}

function findFiles(folder: string, manifest: GameManifest | PluginManifest): [string, string][] {
  if (manifest.assets === undefined) return [];
  const files = globSync(`${manifest.assets}/**/*`, { cwd: folder, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .map((file) => file.split(path.sep).join('/'))
    .sort();
  try {
    return Object.entries(findAssets(manifest, files));
  } catch (error) {
    if (error instanceof PlatformError) throw new Problem(error.message);
    throw error;
  }
}
