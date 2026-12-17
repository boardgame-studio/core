import { existsSync, globSync } from 'node:fs';
import path from 'node:path';
import type { GameEntry } from '@boardgame-studio/studio-protocol';
import { MANIFEST, readManifest, readProject } from './read-project.js';

export function isGame(folder: string): boolean {
  return existsSync(path.join(folder, MANIFEST));
}

/** Returns the folder itself when it is a game, or the games up to three levels below. */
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
    ({ name, description } = readManifest(folder));
    readProject(folder);
    return { id, folder, name, description, problem: null };
  } catch (error) {
    const problem = error instanceof Error ? error.message : String(error);
    return { id, folder, name, description, problem };
  }
}
