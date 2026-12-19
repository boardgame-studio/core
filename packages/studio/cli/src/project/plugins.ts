import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { parsePluginManifest, type GameManifest, type PluginManifest } from '@boardgame-studio/sdk';
import { Problem } from '../problem.js';
import { findPackage } from './find-package.js';
import { PLATFORM_VERSION, supportsPlatform } from './platform-version.js';
import { readJsonFile } from './read-json.js';
import { getRealPath } from './real-path.js';

export const PLUGIN_MANIFEST = 'plugin.json';

/** A plugin of a game, as it is installed. */
export interface InstalledPlugin {
  /** The name of the npm package. */
  readonly packageName: string;
  /** The real place of the package. It can be outside of the game folder. */
  readonly folder: string;
  readonly version: string;
  readonly manifest: PluginManifest;
}

/** The subpaths that a package exports. A package without `exports` exports none. */
function readExports(folder: string): readonly string[] {
  const { exports } = readJsonFile(path.join(folder, 'package.json')) as {
    readonly exports?: unknown;
  };
  if (typeof exports === 'string') return ['.'];
  return exports !== null && typeof exports === 'object' ? Object.keys(exports) : [];
}

/**
 * Finds the plugins that a game lists, in the first of the folders that has them installed. Throws
 * a `Problem` that says what to do.
 */
export function readPlugins(
  folders: readonly string[],
  { plugins }: GameManifest,
): InstalledPlugin[] {
  const found = plugins.map((name) => readPlugin(folders, name));
  for (const [index, { packageName, manifest }] of found.entries()) {
    const other = found.slice(0, index).find((plugin) => plugin.manifest.id === manifest.id);
    if (other) {
      throw new Problem(
        `The plugins "${other.packageName}" and "${packageName}" have the same ID "${manifest.id}".\nA game can use only one of them.`,
      );
    }
  }
  return found;
}

function readPlugin(folders: readonly string[], packageName: string): InstalledPlugin {
  const installed = folders.reduce<ReturnType<typeof findPackage>>(
    (found, folder) => found ?? findPackage(folder, packageName),
    null,
  );
  if (!installed) {
    throw new Problem(
      `The plugin "${packageName}" is not installed.\nAdd it to package.json, and install the dependencies, for example with: pnpm add ${packageName}`,
    );
  }
  const folder = getRealPath(installed.folder);
  const file = path.join(folder, PLUGIN_MANIFEST);
  if (!existsSync(file)) {
    throw new Problem(
      `The package "${packageName}" has no ${PLUGIN_MANIFEST}, so it is no plugin.`,
    );
  }
  const result = parsePluginManifest(readJsonFile(file));
  if (!result.ok) throw new Problem(`${file} has problems:\n${result.message}`);
  const { manifest } = result;
  if (!supportsPlatform(manifest.platform)) {
    throw new Problem(
      `The plugin "${packageName}" needs version ${manifest.platform} of the platform, but this is version ${PLATFORM_VERSION}.`,
    );
  }
  const exported = readExports(folder);
  const missing = manifest.levels.filter((level) => !exported.includes(`./${level}`));
  if (missing.length > 0) {
    throw new Problem(
      `The plugin "${packageName}" lists the levels ${missing.map((level) => `"${level}"`).join(', ')} in ${PLUGIN_MANIFEST}, but its package.json does not export ${missing.map((level) => `"./${level}"`).join(', ')}.\nEach level is a subpath export of the package with the same name.`,
    );
  }
  const { assets } = manifest;
  if (
    assets !== undefined &&
    !statSync(path.join(folder, assets), { throwIfNoEntry: false })?.isDirectory()
  ) {
    throw new Problem(
      `${file} has problems:\n  "assets" is "${assets}", but there is no such folder.`,
    );
  }
  return { packageName, folder, version: installed.version, manifest };
}
