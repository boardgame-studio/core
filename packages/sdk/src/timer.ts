import type { Random } from './random.js';
import type { TransitionResult } from './transition.js';

/** How long the players may take. Every player may see it. */
export interface TimeLimit {
  /**
   * Names what is limited, such as `round-3-ana`. The clock continues while the ID stays the same,
   * and it starts again when the ID changes.
   */
  readonly id: string;
  /** A whole number of seconds, from 1 to 2,000,000. */
  readonly seconds: number;
}

/**
 * The rules for running out of time.
 *
 * Rules never read a clock. The runtime measures the time and tells the engine when it is over. The
 * timeout then becomes a part of the history, so a replay does not have to wait.
 */
export interface GameTimer<State, Event> {
  /** Returns the limit that applies now, or `null` when the players may take all the time they want. */
  getTimeLimit(state: State): TimeLimit | null;

  /** Applies the consequence of a timeout, such as a lost turn. It must accept. */
  onTimeout(state: State, context: { readonly random: Random }): TransitionResult<State, Event>;
}
