import { z } from '@boardgame-studio/sdk';

/**
 * The version of everything that the Studio app and the `bgs` of a game say to each other: the line
 * of `bgs serve`, the messages (messages.ts) and the local API (api.ts).
 *
 * Both sides must have the same one. Increase it when a game from before no longer works with the
 * app, or the other way round.
 */
export const CONTRACT_VERSION = 5;

/**
 * The file descriptor of `bgs serve` with its connections. The app opens a session of HTTP/2 there,
 * and one stream (`CONNECT`) for each connection to its port.
 */
export const SERVE_CHANNEL = 3;

const lineSchema = z.object({ source: z.literal('bgs serve'), contract: z.int() });

const servedGameSchema = lineSchema.extend({
  /** The version of the core that the game has installed. */
  platformVersion: z.string(),
  /** Such as `http://localhost:51234`. The pages of the Studio and the API are there. */
  origin: z.url(),
  /** Names the game in its addresses: see `getGamePage`, `getGameApi` and `getGameHost`. */
  id: z.string(),
  name: z.string(),
});

/** A game that `bgs serve` runs for the Studio app. */
export type ServedGame = Omit<z.infer<typeof servedGameSchema>, 'source' | 'contract'>;

/** The line that `bgs serve` prints when the game is ready. */
export function writeServedGame(game: ServedGame): string {
  return JSON.stringify({ source: 'bgs serve', contract: CONTRACT_VERSION, ...game });
}

/** Reads a line of `bgs serve`. Returns `null` for any other line. */
export function readServedGame(
  line: string,
):
  | { readonly ok: true; readonly game: ServedGame }
  | { readonly ok: false; readonly contract: number; readonly problem: string }
  | null {
  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }
  // The version first: the rest may look different in another one.
  const start = lineSchema.safeParse(data);
  if (!start.success) return null;
  const { contract } = start.data;
  if (contract !== CONTRACT_VERSION) {
    const older = contract < CONTRACT_VERSION ? 'the game' : 'the Studio';
    const problem = `This game has another version of the core than the Studio can open. Update ${older}.`;
    return { ok: false, contract, problem };
  }
  const read = servedGameSchema.safeParse(data);
  if (!read.success) return { ok: false, contract, problem: z.prettifyError(read.error) };
  const { platformVersion, origin, id, name } = read.data;
  return { ok: true, game: { platformVersion, origin, id, name } };
}
