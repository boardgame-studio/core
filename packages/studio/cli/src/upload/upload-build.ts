import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { listBundleFiles } from '@boardgame-studio/studio-project';
import type { BuildResult } from '../build/build-game.js';
import { sendBuild, type Platform } from './platform.js';

/** The folders of a game, which go with all that is in them, such as tests. */
const FOLDERS = ['core', 'client', 'docs'];
/** What goes from beside these folders. The rest there is for work on this computer. */
const BESIDE =
  /^(game\.json|analytics\.json|package\.json|tsconfig[\w.-]*\.json|(readme|licen[cs]e)(\.\w+)?)$/i;

/**
 * Sends a build with the source of its game, as the site of the platform does. Says in a few lines
 * where to find it. It is not released: that takes a person on the site. Throws a `Problem`.
 */
export async function uploadBuild(
  platform: Platform,
  { folder, manifest, sources }: BuildResult,
  game: string,
): Promise<string> {
  const { files, left } = listSource(game, sources);
  const { page, build, created } = await sendBuild(platform, {
    files: encode(folder, listBundleFiles(folder).concat('manifest.json')),
    source: encode(game, files),
  });
  if (!created) return `The platform has this build already, as ${build.version}: ${page}`;
  return [
    `Uploaded ${manifest.name} ${build.version}: ${page}`,
    ...(left.length > 0 ? [`Not a part of the game, so not sent: ${left.join(', ')}`] : []),
    'Only you see it until you release it there.',
  ].join('\n');
}

/**
 * The files of a game for the platform, by their paths with "/", and what stays here from beside
 * them. A file from another place goes too when the build used it.
 */
function listSource(
  folder: string,
  used: readonly string[],
): { files: string[]; left: readonly string[] } {
  const files = new Set(used);
  const left = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const { name } = entry;
    if (isPrivate(name)) continue;
    if (entry.isDirectory() && FOLDERS.includes(name)) {
      for (const file of listFolder(folder, `${name}/`)) files.add(file);
    } else if (entry.isFile() && BESIDE.test(name)) {
      files.add(name);
    } else if (!used.some((file) => file === name || file.startsWith(`${name}/`))) {
      left.push(entry.isDirectory() ? `${name}/` : name);
    }
  }
  return { files: [...files], left };
}

/** Hidden files and folders, such as `.env`, and `node_modules` never leave the computer. */
const isPrivate = (name: string) => name.startsWith('.') || name === 'node_modules';

/** All files below a folder. A link is left out, because it can lead out of the game. */
function listFolder(folder: string, prefix: string): string[] {
  return readdirSync(path.join(folder, prefix), { withFileTypes: true }).flatMap((entry) => {
    if (isPrivate(entry.name)) return [];
    if (entry.isDirectory()) return listFolder(folder, `${prefix}${entry.name}/`);
    return entry.isFile() ? [`${prefix}${entry.name}`] : [];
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
