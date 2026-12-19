import type { PlayerId } from './player.js';

/**
 * A named part of the game in which one or more players must act, in any order.
 *
 * A game can return `waitingFor` from `getActivePlayers`.
 */
export interface Phase<Name extends string = string> {
  readonly name: Name;
  readonly waitingFor: readonly PlayerId[];
}

export function startPhase<Name extends string>(
  name: Name,
  players: readonly PlayerId[],
): Phase<Name> {
  return { name, waitingFor: players };
}

/** Records that the player has nothing more to do in this phase. */
export function finishPhaseFor<Name extends string>(
  phase: Phase<Name>,
  playerId: PlayerId,
): Phase<Name> {
  return { ...phase, waitingFor: phase.waitingFor.filter((waiting) => waiting !== playerId) };
}

export function isPhaseFinished(phase: Phase): boolean {
  return phase.waitingFor.length === 0;
}
