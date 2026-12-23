import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseManifest, type GameManifest } from '@boardgame-studio/sdk';
import { Problem } from './problem.js';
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
  /**
   * The package of the rules: the nearest folder with `package.json` above the rules file. The SDK
   * and the plugins of the game are installed for it. It is the game folder itself, or a folder
   * inside it, such as `core`.
   */
  readonly coreFolder: string;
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
  checkVersions(findPackageFolder(folder, manifest.rules), manifest);
  return { folder, manifest, ...readParts(folder, manifest) };
}

/** Finds the packages of a game whose manifest has no problem. Throws a `Problem`. */
export function readParts(
  folder: string,
  manifest: GameManifest,
): Pick<Project, 'coreFolder' | 'plugins' | 'renderers'> {
  const coreFolder = findPackageFolder(folder, manifest.rules);
  // A plugin can also be installed only for a renderer, for the level of its technology.
  const rendererFolders = manifest.clients.flatMap(({ module }) =>
    module === undefined ? [] : [findPackageFolder(folder, module)],
  );
  return {
    coreFolder,
    plugins: readPlugins([...new Set([coreFolder, ...rendererFolders, folder])], manifest),
    renderers: readRenderers(folder, manifest),
  };
}

/** The nearest folder with `package.json` above a file of the game, but not above the game. */
function findPackageFolder(folder: string, file: string): string {
  let place = path.dirname(path.join(folder, file));
  while (place.startsWith(folder + path.sep)) {
    if (existsSync(path.join(place, 'package.json'))) return place;
    place = path.dirname(place);
  }
  return folder;
}

export function readManifest(folder: string): GameManifest {
  const file = path.join(folder, MANIFEST);
  const result = parseManifest(readJsonFile(file));
  if (!result.ok) throw new Problem(`${file} has problems:\n${result.message}`);
  return result.manifest;
}

export function checkFiles(folder: string, manifest: GameManifest): void {
  const missing = (['rules', 'bots', 'metrics', 'assets'] as const).flatMap((name) => {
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
  for (const { name, module } of manifest.clients) {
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
      `"${name}" needs version ${platform} of the platform, but this is version ${PLATFORM_VERSION}.\nInstall a version of @boardgame-studio/studio-cli that fits, or change "platform" in ${MANIFEST} after you have tested the game.`,
    );
  }
  const installed = findPackage(folder, '@boardgame-studio/sdk')?.version;
  if (installed === undefined) {
    throw new Problem(
      `"${name}" has no @boardgame-studio/sdk.\nAdd it to package.json, and install the dependencies, for example with: pnpm install`,
    );
  }
  if (installed !== PLATFORM_VERSION) {
    throw new Problem(
      `"${name}" uses version ${installed} of @boardgame-studio/sdk, but the CLI has version ${PLATFORM_VERSION}.\nInstall the same version of all @boardgame-studio packages.`,
    );
  }
}
