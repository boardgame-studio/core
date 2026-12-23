import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { listBundleFiles } from '@boardgame-studio/studio-project';
import type { BuildResult } from '../build/build-game.js';
import { sendBuild, type Platform } from './platform.js';

/**
 * Sends a build with the source of its game, as the site of the platform does. Says in a few lines
 * where to find it. It is not released: that takes a person on the site. Throws a `Problem`.
 */
export async function uploadBuild(
  platform: Platform,
  { folder, manifest }: BuildResult,
  game: string,
): Promise<string> {
  const { page, build, created } = await sendBuild(platform, {
    files: encode(folder, listBundleFiles(folder).concat('manifest.json')),
    source: encode(game, listSource(game)),
  });
  return created
    ? `Uploaded ${manifest.name} ${build.version}: ${page}\nOnly you see it until you release it there.`
    : `The platform has this build already, as ${build.version}: ${page}`;
}

/**
 * The files of a game that a designer edits, by their paths with "/". Files and folders that begin
 * with a dot, such as `.env`, and `node_modules` never leave the computer. A link is left out too,
 * because it can lead out of the folder.
 */
export function listSource(folder: string, prefix = ''): string[] {
  return readdirSync(path.join(folder, prefix), { withFileTypes: true }).flatMap((entry) => {
    const { name } = entry;
    if (name.startsWith('.') || name === 'node_modules') return [];
    if (entry.isDirectory()) return listSource(folder, `${prefix}${name}/`);
    return entry.isFile() ? [`${prefix}${name}`] : [];
  });
}

function encode(folder: string, files: readonly string[]): Record<string, string> {
  return Object.fromEntries(
    [...new Set(files)].map((file) => [
      file,
      readFileSync(path.join(folder, file)).toString('base64'),
    ]),
  );
}
