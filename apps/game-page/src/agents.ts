import { randomAgent, type AnyAgent } from '@boardgame-studio/sdk';
import type { LoadedGame } from '@boardgame-studio/studio-protocol';

export type { AnyAgent };

/** Returns the exported agents of the game by their name, and one that plays at random. */
export function getAgents({ game, agents }: LoadedGame): ReadonlyMap<string, AnyAgent> {
  return new Map([
    ...agents,
    ...(game.getAvailableActions ? [['Random', randomAgent] as const] : []),
  ]);
}
