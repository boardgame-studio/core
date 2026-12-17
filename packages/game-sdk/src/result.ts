import type { PlayerId } from './player.js';

/** How a finished match ended. */
export interface GameResult {
  /** One winner, several players who share the win, or nobody after a draw. */
  readonly winners: readonly PlayerId[];
}
