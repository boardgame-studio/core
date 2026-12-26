import path from 'node:path';
import { matchFileSchema, type MatchNumbers } from '@boardgame-studio/studio-protocol';
import { getVersionFolder, isBundle, readBundle } from '@boardgame-studio/studio-project';
import { HttpError } from '../server/http.js';
import type { SaveStore } from '../server/saves.js';
import { runWorker } from './run-worker.js';

/**
 * Plays a kept match again with the build of its version, and gives its numbers. Throws an
 * `HttpError`, such as when there is no such build.
 */
export async function measureMatch(
  store: SaveStore,
  gameFolder: string,
  { version, name }: { version: string; name: string },
): Promise<MatchNumbers> {
  const json = await store.read(version, name);
  if (json === null) throw new HttpError(404, `There is no match "${name}".`);
  const file: unknown = JSON.parse(json);
  if (!matchFileSchema.safeParse(file).success) {
    throw new HttpError(400, `"${name}" is not a saved match.`);
  }
  const folder = isBundle(gameFolder)
    ? gameFolder
    : path.join(getVersionFolder(gameFolder, version), 'build');
  if (!isBundle(folder)) {
    throw new HttpError(
      409,
      `Make a build of version ${version} to see the numbers of this match.`,
    );
  }
  const { manifest } = readBundle(folder);
  return runWorker<MatchNumbers>('measure-match-worker', {
    rules: path.join(folder, manifest.rules),
    metrics: manifest.metrics === undefined ? null : path.join(folder, manifest.metrics),
    match: file,
  });
}
