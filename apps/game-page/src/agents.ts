import { findAgents, randomAgent, type AnyAgent } from '@boardgame-studio/sdk';
import type { AnyGame, GameModules } from './game-modules.js';

export type { AnyAgent };

/** Returns the exported agents of the game by their name, and one that plays at random. */
export function getAgents(game: AnyGame, { agents }: GameModules): ReadonlyMap<string, AnyAgent> {
  return new Map([
    ...findAgents(agents ?? {}),
    ...(game.getAvailableActions ? [['Random', randomAgent] as const] : []),
  ]);
}
