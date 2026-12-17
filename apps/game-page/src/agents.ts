import { randomAgent, type GameCommand, type PlayerAgent } from '@boardgame-studio/game-sdk';
import type { AnyGame, GameModules } from './game-modules.js';

export type AnyAgent = PlayerAgent<unknown, GameCommand>;

/** Returns the exported agents of the game by their name, and one that plays at random. */
export function getAgents(game: AnyGame, { agents }: GameModules): ReadonlyMap<string, AnyAgent> {
  const own = Object.entries(agents ?? {}).filter((entry): entry is [string, AnyAgent] =>
    isAgent(entry[1]),
  );
  return new Map([...own, ...(game.getAvailableActions ? [['Random', randomAgent] as const] : [])]);
}

function isAgent(value: unknown): value is AnyAgent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'chooseCommand' in value &&
    typeof value.chooseCommand === 'function'
  );
}
