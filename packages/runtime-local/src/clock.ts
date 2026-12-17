import type { Clock } from '@boardgame-studio/state-engine';

/** The clock of the browser. Changes of the computer's time do not affect it. */
export const systemClock: Clock = {
  now: () => performance.now(),
  schedule: (callback, milliseconds) => {
    const id = setTimeout(callback, milliseconds);
    return () => {
      clearTimeout(id);
    };
  },
};
