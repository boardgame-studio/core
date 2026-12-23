import { randomBot, type BotEntry } from '@boardgame-studio/sdk';
import type { LoadedGame } from '@boardgame-studio/studio-protocol';
import { moveToWorkers, type BotWorker } from './worker-bots.js';

/** The bot that every game has which lists its actions. */
const RANDOM: BotEntry = {
  id: 'Random',
  name: 'Random',
  description: 'Plays any legal move.',
  bot: randomBot,
};

/**
 * Returns the bots of the game by their IDs, and one that plays at random. With `createWorker`, the
 * bots of the game think in workers.
 */
export function getBots(
  { game, bots }: LoadedGame,
  createWorker: (() => BotWorker) | null = null,
): ReadonlyMap<string, BotEntry> {
  const offered = createWorker ? moveToWorkers(bots, createWorker) : bots;
  return new Map([
    ...offered,
    ...(game.getAvailableActions && !offered.has(RANDOM.id) ? [[RANDOM.id, RANDOM] as const] : []),
  ]);
}
