import { existsSync, globSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { parseManifest, type GameManifest } from '@boardgame-studio/game-sdk';
import semver from 'semver';
import { Problem } from '../problem.js';
import { getRealPath } from './real-path.js';

const MANIFEST = 'game.json';

/** A game folder that is ready to be opened. */
export interface Project {
  /** The absolute path of the folder with `game.json`. It can be anywhere, also without git. */
  readonly folder: string;
  readonly manifest: GameManifest;
}

/** The version of this package. All platform packages have the same version. */
export const PLATFORM_VERSION = readVersion(new URL('../../package.json', import.meta.url));

/** Reads a game folder. Throws a `Problem` that says what to do. */
export function readProject(givenFolder: string): Project {
  const folder = getRealPath(path.resolve(givenFolder));
  if (!existsSync(folder)) throw new Problem(`The folder ${folder} does not exist.`);
  if (!existsSync(path.join(folder, MANIFEST))) throw noManifest(folder);
  const manifest = readManifest(folder);
  checkFiles(folder, manifest);
  checkVersions(folder, manifest);
  return { folder, manifest };
}

export function readManifest(folder: string): GameManifest {
  const file = path.join(folder, MANIFEST);
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Problem(`${file} is not valid JSON: ${getMessage(error)}`);
  }
  const result = parseManifest(json);
  if (!result.ok) throw new Problem(`${file} has problems:\n${result.message}`);
  return result.manifest;
}

/** In a repository with several games, the developer probably wants one of the folders below. */
function noManifest(folder: string): Problem {
  const games = globSync(`{*,*/*,*/*/*}/${MANIFEST}`, {
    cwd: folder,
    exclude: (name) => path.basename(name) === 'node_modules',
  }).map((file) => path.dirname(file));
  const hint =
    games.length === 0
      ? 'Run this command in the folder of a game, or give the folder: bgs dev my-game'
      : `There are games in other folders. Choose one:\n${games
          .sort()
          .slice(0, 10)
          .map((game) => `  bgs dev ${game}`)
          .join('\n')}`;
  return new Problem(`${folder} has no ${MANIFEST}, so it is not a game folder.\n${hint}`);
}

export function checkFiles(folder: string, manifest: GameManifest): void {
  const missing = (['rules', 'presentation', 'agents', 'assets'] as const).flatMap((name) => {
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
  if (missing.length > 0) {
    throw new Problem(`${path.join(folder, MANIFEST)} has problems:\n${missing.join('\n')}`);
  }
}

function checkVersions(folder: string, { name, platform }: GameManifest): void {
  if (!semver.satisfies(PLATFORM_VERSION, platform, { includePrerelease: true })) {
    throw new Problem(
      `"${name}" needs version ${platform} of the platform, but this is version ${PLATFORM_VERSION}.\nInstall a version of @boardgame-studio/cli that fits, or change "platform" in ${MANIFEST} after you have tested the game.`,
    );
  }
  const installed = findSdkVersion(folder);
  if (installed === null) {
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

/** The package can also be in a folder above, in a repository with several games. */
function findSdkVersion(folder: string): string | null {
  // `require.resolve` also looks at NODE_PATH, which pnpm sets, but the browser build does not.
  const file = path.join(folder, 'node_modules/@boardgame-studio/game-sdk/package.json');
  if (existsSync(file)) return readVersion(file);
  const parent = path.dirname(folder);
  return parent === folder ? null : findSdkVersion(parent);
}

function readVersion(file: string | URL): string {
  return (JSON.parse(readFileSync(file, 'utf8')) as { version: string }).version;
}

function getMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
