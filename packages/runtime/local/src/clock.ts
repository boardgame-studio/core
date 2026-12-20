import type { Clock } from '@boardgame-studio/core-engine';

// The runtime compiles without the DOM library, so that it can run anywhere. These three exist in
// browsers, in workers and in Node.js.
declare function setTimeout(callback: () => void, milliseconds: number): unknown;
declare function clearTimeout(id: unknown): void;
declare const performance: { now(): number };

/** The clock of the system. Changes of the computer's time do not affect it. */
export const systemClock: Clock = {
  now: () => performance.now(),
  schedule: (callback, milliseconds) => {
    const id = setTimeout(callback, milliseconds);
    return () => {
      clearTimeout(id);
    };
  },
};
