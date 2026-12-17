import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  parsePluginManifest,
  type GameManifest,
  type PluginManifest,
} from '@boardgame-studio/game-sdk';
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

/** Finds the plugins that a game lists. Throws a `Problem` that says what to do. */
export function readPlugins(folder: string, { plugins }: GameManifest): InstalledPlugin[] {
  const found = plugins.map((name) => readPlugin(folder, name));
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

function readPlugin(gameFolder: string, packageName: string): InstalledPlugin {
  const installed = findPackage(gameFolder, packageName);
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
