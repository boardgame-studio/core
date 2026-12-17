import type { GameResult } from '@boardgame-studio/game-sdk';
import type { PresentationInput } from './adapter.js';

/**
 * Adds "winner" to the name of a player who has won the finished match. Every game marks the
 * winner the same way.
 */
export function markWinner(name: string, playerId: string, result: GameResult | null): string {
  return result?.winners.includes(playerId) ? `${name} (winner)` : name;
}

/** Says in one sentence who must act, or how the match ended. */
export function describeStatus({
  playerId,
  activePlayers,
  result,
  names,
}: Pick<
  PresentationInput<unknown, unknown, unknown>,
  'playerId' | 'activePlayers' | 'result' | 'names'
>): string {
  const nameOf = (id: string) => names[id] ?? id;
  if (result) {
    const winners = result.winners.map(nameOf);
    if (winners.length === 0) return 'Nobody wins';
    return winners.length === 1
      ? `${joinNames(winners)} wins`
      : `${joinNames(winners)} share the win`;
  }
  if (activePlayers.includes(playerId)) return `Your turn, ${nameOf(playerId)}`;
  return `Waiting for ${joinNames(activePlayers.map(nameOf))}`;
}

/** Joins names for a sentence, such as "Ana, Boris, and Ceca". */
export function joinNames(names: readonly string[]): string {
  const last = names.at(-1) ?? '';
  if (names.length < 3) return names.join(' and ');
  return `${names.slice(0, -1).join(', ')}, and ${last}`;
}
