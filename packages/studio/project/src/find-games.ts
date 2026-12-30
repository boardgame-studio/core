import { existsSync, globSync } from 'node:fs';
import path from 'node:path';
import type { GameEntry } from '@boardgame-studio/studio-protocol';
import { listBuilds } from './builds.js';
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
  let entry: GameEntry = {
    id,
    folder,
    name: null,
    description: null,
    tags: [],
    version: null,
    players: null,
    builtAt: null,
    problem: null,
  };
  try {
    if (isBundle(folder)) {
      const { name, description, tags, version = null, players } = readBundle(folder).manifest;
      return { ...entry, name, description, tags, version, players };
    }
    const { name, description, tags, version = null } = readWrittenManifest(folder);
    const [newest] = listBuilds(folder);
    entry = {
      ...entry,
      name,
      description,
      tags,
      version,
      players: newest?.players ?? null,
      builtAt: newest?.builtAt ?? null,
    };
    readProject(folder);
    return entry;
  } catch (error) {
    return { ...entry, problem: error instanceof Error ? error.message : String(error) };
  }
}
