import { randomAgent, type AnyAgent } from '@boardgame-studio/sdk';
import type { LoadedGame } from '@boardgame-studio/studio-protocol';
import { moveToWorkers, type AgentWorker } from './worker-agents.js';

export type { AnyAgent };

/**
 * Returns the exported agents of the game by their name, and one that plays at random. With
 * `createWorker`, the exported agents think in workers.
 */
export function getAgents(
  { game, agents }: LoadedGame,
  createWorker: (() => AgentWorker) | null = null,
): ReadonlyMap<string, AnyAgent> {
  return new Map([
    ...(createWorker ? moveToWorkers(agents, createWorker) : agents),
    ...(game.getAvailableActions ? [['Random', randomAgent] as const] : []),
  ]);
}
