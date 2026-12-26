import path from 'node:path';
import {
  listBuilds,
  packBuild,
  Problem,
  readBundle,
  sendBuild,
  type Platform,
} from '@boardgame-studio/studio-project';
import type { BuildResult } from '../build/build-game.js';

/** Finds the build of a version in a game folder. Throws a `Problem`. */
export function findBuild(game: string, version: string): Pick<BuildResult, 'folder' | 'manifest'> {
  const builds = listBuilds(path.resolve(game));
  const build = builds.find((build) => build.version === version);
  if (build) return readBundle(build.folder);
  const versions = builds.slice(0, 5).map((build) => build.version);
  throw new Problem(
    `There is no build ${version} in this folder.${versions.length > 0 ? ` There are: ${versions.join(', ')}.` : ' Run bgs build first.'}`,
  );
}

/**
 * Sends a build, and never the source of the game. Beside it goes `analytics.json`, which only chooses
 * charts: it is no part of the bundle, so other charts need no new version. Says in a few lines
 * where to find the build. It is not released: that takes a person on the site. Throws a `Problem`.
 */
export async function uploadBuild(
  platform: Platform,
  { folder, manifest }: Pick<BuildResult, 'folder' | 'manifest'>,
  game: string,
): Promise<string> {
  const { page, build, created } = await sendBuild(platform, await packBuild(game, folder));
  if (!created) return `The platform has this build already, as ${build.version}: ${page}`;
  return [
    `Uploaded ${manifest.name} ${build.version}: ${page}`,
    'Your code stays on this computer. Only you see the build until you release it there.',
  ].join('\n');
}
