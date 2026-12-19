import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseManifest, type GameManifest } from '@boardgame-studio/game-sdk';
import { Problem } from '../problem.js';
import { findPackage } from './find-package.js';
import { PLATFORM_VERSION, supportsPlatform } from './platform-version.js';
import { readPlugins, type InstalledPlugin } from './plugins.js';
import { readRenderers, type InstalledRenderer } from './renderers.js';
import { readJsonFile } from './read-json.js';
import { getRealPath } from './real-path.js';

export const MANIFEST = 'game.json';

/** A game folder that is ready to be opened. */
export interface Project {
  /** The absolute path of the folder with `game.json`. It can be anywhere, also without git. */
  readonly folder: string;
  readonly manifest: GameManifest;
  readonly plugins: readonly InstalledPlugin[];
  readonly renderers: readonly InstalledRenderer[];
}

/** Reads a game folder. Throws a `Problem` that says what to do. */
export function readProject(givenFolder: string): Project {
  const folder = getRealPath(path.resolve(givenFolder));
  if (!existsSync(folder)) throw new Problem(`The folder ${folder} does not exist.`);
  if (!existsSync(path.join(folder, MANIFEST))) {
    throw new Problem(
      `${folder} has no ${MANIFEST}, so it is not a game folder.\nRun this command in the folder of a game, or give the folder: bgs dev my-game`,
    );
  }
  const manifest = readManifest(folder);
  checkFiles(folder, manifest);
  checkVersions(folder, manifest);
  return {
    folder,
    manifest,
    plugins: readPlugins(folder, manifest),
    renderers: readRenderers(folder, manifest),
  };
}

export function readManifest(folder: string): GameManifest {
  const file = path.join(folder, MANIFEST);
  const result = parseManifest(readJsonFile(file));
  if (!result.ok) throw new Problem(`${file} has problems:\n${result.message}`);
  return result.manifest;
}

export function checkFiles(folder: string, manifest: GameManifest): void {
  const missing = (['rules', 'agents', 'assets'] as const).flatMap((name) => {
    const file = manifest[name];
    if (file === undefined) return [];
    const stats = statSync(path.join(folder, file), { throwIfNoEntry: false });
    const isRight = name === 'assets' ? stats?.isDirectory() : stats?.isFile();
    return isRight
      ? []
      : [
          `  "${name}" is "${file}", but there is no such ${name === 'assets' ? 'folder' : 'file'}.`,
        ];
  });
  for (const { name, module } of manifest.renderers) {
    if (
      module !== undefined &&
      !statSync(path.join(folder, module), { throwIfNoEntry: false })?.isFile()
    ) {
      missing.push(`  The renderer "${name}" is in "${module}", but there is no such file.`);
    }
  }
  for (const { file } of manifest.guides) {
    if (!statSync(path.join(folder, file), { throwIfNoEntry: false })?.isFile()) {
      missing.push(`  The guide "${file}" does not exist.`);
    }
  }
  if (missing.length > 0) {
    throw new Problem(`${path.join(folder, MANIFEST)} has problems:\n${missing.join('\n')}`);
  }
}

function checkVersions(folder: string, { name, platform }: GameManifest): void {
  if (!supportsPlatform(platform)) {
    throw new Problem(
      `"${name}" needs version ${platform} of the platform, but this is version ${PLATFORM_VERSION}.\nInstall a version of @boardgame-studio/cli that fits, or change "platform" in ${MANIFEST} after you have tested the game.`,
    );
  }
  const installed = findPackage(folder, '@boardgame-studio/game-sdk')?.version;
  if (installed === undefined) {
    throw new Problem(
      `"${name}" has no @boardgame-studio/game-sdk.\nAdd it to package.json, and install the dependencies, for example with: pnpm install`,
    );
  }
  if (installed !== PLATFORM_VERSION) {
    throw new Problem(
      `"${name}" uses version ${installed} of @boardgame-studio/game-sdk, but the CLI has version ${PLATFORM_VERSION}.\nInstall the same version of all @boardgame-studio packages.`,
    );
  }
}
