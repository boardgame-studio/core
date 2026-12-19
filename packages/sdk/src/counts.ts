import { invalidArgument } from './errors.js';
import type { PlayerId } from './player.js';

/** How many of each resource there are. A resource that is not listed counts as 0. */
export type ResourceCounts<Resource extends string = string> = Readonly<
  Partial<Record<Resource, number>>
>;

export function addResources<Resource extends string>(
  counts: ResourceCounts<Resource>,
  added: ResourceCounts<Resource>,
): ResourceCounts<Resource> {
  return combine(counts, added, 1);
}

/** Returns `null` when there is not enough, so that the game can refuse the command. */
export function removeResources<Resource extends string>(
  counts: ResourceCounts<Resource>,
  removed: ResourceCounts<Resource>,
): ResourceCounts<Resource> | null {
  const remaining = combine(counts, removed, -1);
  return Object.values<number>(remaining as Record<string, number>).some((count) => count < 0)
    ? null
    : remaining;
}

/** The points of each player. `resultFromScores` turns them into a result. */
export type Scores = Readonly<Record<PlayerId, number>>;

/** Gives every player 0 points. */
export function createScores(players: readonly PlayerId[]): Scores {
  return Object.fromEntries(players.map((playerId) => [playerId, 0]));
}

/** Adds points to one player. Use a negative number to take points away. */
export function addScore(scores: Scores, playerId: PlayerId, points: number): Scores {
  const score = Object.hasOwn(scores, playerId) ? scores[playerId] : undefined;
  if (score === undefined) throw invalidArgument(`There is no score for the player "${playerId}".`);
  return { ...scores, [playerId]: score + points };
}

function combine<Resource extends string>(
  counts: ResourceCounts<Resource>,
  changes: ResourceCounts<Resource>,
  sign: 1 | -1,
): ResourceCounts<Resource> {
  const result: Partial<Record<Resource, number>> = { ...counts };
  for (const resource of Object.keys(changes) as Resource[]) {
    const change = changes[resource] ?? 0;
    if (!Number.isSafeInteger(change) || change < 0) {
      throw invalidArgument(`Expected a number of "${resource}" from 0, but got ${change}.`);
    }
    result[resource] = (result[resource] ?? 0) + sign * change;
  }
  return result;
}
