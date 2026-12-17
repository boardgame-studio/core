import type { TimeLimit } from '@boardgame-studio/game-sdk';
import type { SubmitResult } from './session.js';

/** The time, as provided by a runtime. Tests can provide a clock that they control. */
export interface Clock {
  /** Returns the current time in milliseconds. */
  now(): number;
  /** Calls the function once after the delay. Returns a function that cancels the call. */
  schedule(callback: () => void, milliseconds: number): () => void;
}

interface TimedSession<Event> {
  readonly timeLimit: TimeLimit | null;
  submitTimeout(limitId: string): SubmitResult<Event>;
}

/** Watches the time limits of one match and reports a timeout to its session. */
export class MatchTimer<Event> {
  readonly #session: TimedSession<Event>;
  readonly #clock: Clock;
  readonly #onTimeout: (outcome: SubmitResult<Event>) => void;
  #running: { readonly id: string; readonly deadline: number; readonly cancel: () => void } | null =
    null;

  /** `onTimeout` receives the outcome, for example to send the events to the players. */
  constructor(
    session: TimedSession<Event>,
    clock: Clock,
    onTimeout: (outcome: SubmitResult<Event>) => void,
  ) {
    this.#session = session;
    this.#clock = clock;
    this.#onTimeout = onTimeout;
    this.update();
  }

  /** When the time is over, in the time of the clock. It is `null` without a limit. */
  get deadline(): number | null {
    return this.#running?.deadline ?? null;
  }

  /** Call it after every change of the match. */
  update(): void {
    const limit = this.#session.timeLimit;
    if (limit?.id === this.#running?.id) return;
    this.stop();
    if (limit === null) return;

    const { id } = limit;
    const milliseconds = limit.seconds * 1000;
    const cancel = this.#clock.schedule(() => {
      this.#running = null;
      // The session ignores the timeout when the match has moved on without an update.
      const outcome = this.#session.submitTimeout(id);
      this.update();
      if (outcome.ok) this.#onTimeout(outcome);
    }, milliseconds);
    this.#running = { id, deadline: this.#clock.now() + milliseconds, cancel };
  }

  /** Stops the clock. A later `update` starts it again with the full time. */
  stop(): void {
    this.#running?.cancel();
    this.#running = null;
  }
}
