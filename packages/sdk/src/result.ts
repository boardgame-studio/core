import type { PlayerId } from './player.js';

/** How a finished match ended. */
export interface GameResult {
  /**
   * One winner, several players who share the win, or nobody.
   *
   * It is empty after a draw, and when all players of a cooperative game lose.
   */
  readonly winners: readonly PlayerId[];
  /** Groups of players from best to worst. Players in the same group are tied. */
  readonly ranking?: readonly (readonly PlayerId[])[];
  readonly scores?: Readonly<Record<PlayerId, number>>;
}

/**
 * Ranks the players by score. All players with the best score share the win.
 *
 * A game with a tie-breaker, or where equal scores mean a draw, needs its own result.
 */
export function resultFromScores(
  scores: Readonly<Record<PlayerId, number>>,
  best: 'highest' | 'lowest' = 'highest',
): GameResult {
  const direction = best === 'highest' ? -1 : 1;
  const values = [...new Set(Object.values(scores))].sort((a, b) => direction * (a - b));
  const ranking = values.map((value) =>
    Object.keys(scores).filter((playerId) => scores[playerId] === value),
  );
  return { winners: ranking[0] ?? [], ranking, scores };
}
