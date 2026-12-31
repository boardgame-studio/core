import path from 'node:path';
import { listBuilds, readBundle } from '@boardgame-studio/studio-project';
import type { BuildPlayers } from '@boardgame-studio/studio-protocol';
import { HttpError } from '../server/http.js';
import { runWorker } from './run-worker.js';

/** Who can play a build of a game: its bots, and how many players. Throws an `HttpError`. */
export async function describeBuild(gameFolder: string, version: string): Promise<BuildPlayers> {
  const build = listBuilds(gameFolder).find((own) => own.version === version);
  if (!build) throw new HttpError(404, `There is no build ${version}.`);
  const { bots } = readBundle(build.folder).manifest;
  return {
    players: build.players,
    bots:
      bots === null
        ? []
        : await runWorker<BuildPlayers['bots']>(
            'describe-build-worker',
            { bots: path.join(build.folder, bots) },
            `The bots of ${version} cannot be read`,
          ),
  };
}
