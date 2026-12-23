import { existsSync, globSync } from 'node:fs';
import path from 'node:path';
import type { GameEntry } from '@boardgame-studio/studio-protocol';
import { isBundle, readBundle } from './bundle.js';
import { MANIFEST, readProject, readWrittenManifest } from './read-project.js';

/** Whether a folder is a game: a game folder with `game.json`, or a bundle of `bgs build`. */
export function isGame(folder: string): boolean {
  return existsSync(path.join(folder, MANIFEST)) || isBundle(folder);
}

/**
 * Returns the folder itself when it is a game, or the game folders up to three levels below. A
 * bundle is found only when it is the folder itself, as it often lives in a game folder.
 */
export function findGames(folder: string): string[] {
  if (isGame(folder)) return [folder];
  return globSync(`{*,*/*,*/*/*}/${MANIFEST}`, {
    cwd: folder,
    exclude: (name) => path.basename(name) === 'node_modules',
  })
    .map((file) => path.join(folder, path.dirname(file)))
    .sort();
}

/** Describes a game for the list, also when it has a problem. */
export function describeGame(folder: string, id: string): GameEntry {
  let name: string | null = null;
  let description: string | null = null;
  try {
    if (isBundle(folder)) {
      ({ name, description } = readBundle(folder).manifest);
      return { id, folder, name, description, problem: null };
    }
    ({ name, description } = readWrittenManifest(folder));
    readProject(folder);
    return { id, folder, name, description, problem: null };
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    return { id, folder, name, description, problem };
  }
}
