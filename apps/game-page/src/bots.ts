import { offerBots, type BotEntry } from '@boardgame-studio/sdk';
import type { LoadedGame } from '@boardgame-studio/studio-protocol';
import { moveToWorkers, type BotWorker } from './worker-bots.js';

/**
 * Returns the bots of the game by their IDs, and the random player. With `createWorker`, the
 * bots of the game think in workers.
 */
export function getBots(
  { game, bots }: LoadedGame,
  createWorker: (() => BotWorker) | null = null,
): ReadonlyMap<string, BotEntry> {
  return offerBots(game, createWorker ? moveToWorkers(bots, createWorker) : bots);
}
