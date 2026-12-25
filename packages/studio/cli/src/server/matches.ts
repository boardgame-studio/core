import { matchFileSchema, type MatchInfo } from '@boardgame-studio/studio-protocol';
import type { SaveStore } from './saves.js';

/** More would make the page slow, because each file is read. */
const LISTED = 200;

/** Describes the newest matches of a store. A file that is no match is left out. */
export async function listMatches(store: SaveStore): Promise<MatchInfo[]> {
  const newest = (await store.list()).slice(0, LISTED);
  const matches = await Promise.all(
    newest.map(async (info) => {
      const file = matchFileSchema.safeParse(parse(await store.read(info.version, info.name)));
      if (!file.success) return [];
      const { players, revision, seats, winners } = file.data;
      const nameOf = (player: string) => seats[players.indexOf(player)]?.name ?? player;
      return [{ ...info, moves: revision, seats, winners: winners?.map(nameOf) ?? null }];
    }),
  );
  return matches.flat();
}

function parse(json: string | null): unknown {
  try {
    return json === null ? null : JSON.parse(json);
  } catch {
    return null;
  }
}
