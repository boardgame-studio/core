import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { BUNDLE_MANIFEST, gameVersion, parseBundleManifest } from '@boardgame-studio/sdk';
import { NO_VERSION, type BuildInfo } from '@boardgame-studio/studio-protocol';

/** What the tools make for a game. Git ignores it. Each version of the game has a folder in it. */
export const OUTPUT_FOLDER = '.bgs';

/** What a version of a game has in its folder. */
export type OutputKind = 'build' | 'saves' | 'playtests' | 'simulations';

/** The folder of a version, such as `.bgs/0.3.0` in the game folder. */
export function getVersionFolder(gameFolder: string, version: string = NO_VERSION): string {
  return path.join(findOutputOwner(gameFolder), OUTPUT_FOLDER, version);
}

/**
 * The folder whose `.bgs` belongs to a game folder or a bundle. For a build in its usual place, this
 * is the game that it was made from.
 */
function findOutputOwner(folder: string): string {
  const versionFolder = path.dirname(folder);
  const isUsual =
    path.basename(folder) === 'build' &&
    gameVersion.safeParse(path.basename(versionFolder)).success &&
    path.basename(path.dirname(versionFolder)) === OUTPUT_FOLDER;
  return isUsual ? path.dirname(path.dirname(versionFolder)) : folder;
}

/** The versions of a game that have a folder. */
export function listVersions(gameFolder: string): string[] {
  const outputs = path.join(findOutputOwner(gameFolder), OUTPUT_FOLDER);
  if (!existsSync(outputs)) return [];
  return readdirSync(outputs).filter((name) => gameVersion.safeParse(name).success);
}

/** A build of a game on this computer. */
export interface KeptBuild extends BuildInfo {
  readonly folder: string;
  readonly players: { readonly min: number; readonly max: number };
}

/** The builds of a game folder, the newest first. Their files are checked when one opens. */
export function listBuilds(gameFolder: string): KeptBuild[] {
  return listVersions(gameFolder)
    .flatMap((version) => {
      const folder = path.join(getVersionFolder(gameFolder, version), 'build');
      const file = path.join(folder, BUNDLE_MANIFEST);
      try {
        const parsed = parseBundleManifest(JSON.parse(readFileSync(file, 'utf8')));
        if (!parsed.ok) return [];
        const { players } = parsed.manifest;
        return [{ version, builtAt: statSync(file).mtime.toISOString(), folder, players }];
      } catch {
        return [];
      }
    })
    .sort((a, b) => b.builtAt.localeCompare(a.builtAt));
}
