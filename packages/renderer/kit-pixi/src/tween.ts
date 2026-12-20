/** Starts and ends slowly. `progress` is between 0 and 1. */
export function ease(progress: number): number {
  return progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
}

/** Mixes two numbers: `from` at 0, and `to` at 1. */
export function mix(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

export interface TweenOptions {
  /** In milliseconds. With 0, `onUpdate` gets 1 at once. */
  readonly duration: number;
  /** Receives the progress after the easing, from 0 to 1. Change the display objects here. */
  readonly onUpdate: (progress: number) => void;
  /** The default starts and ends slowly. */
  readonly easing?: (progress: number) => number;
  /** Ends the tween at once, at its end. */
  readonly signal?: AbortSignal;
}

/**
 * Animates something over the frames of the screen. The promise resolves after the last step, so
 * that the renderer can report `shown` when all of its tweens are over. Remember to draw the stage
 * in `onUpdate`, for example with `redraw`.
 */
export function tween({ duration, onUpdate, easing = ease, signal }: TweenOptions): Promise<void> {
  return new Promise((resolve) => {
    let frame = 0;
    const finish = () => {
      cancelAnimationFrame(frame);
      signal?.removeEventListener('abort', finish);
      onUpdate(1);
      resolve();
    };
    if (duration <= 0 || signal?.aborted) {
      finish();
      return;
    }
    signal?.addEventListener('abort', finish);
    const start = performance.now();
    const step = (time: number) => {
      const progress = Math.min(Math.max((time - start) / duration, 0), 1);
      if (progress >= 1) {
        finish();
        return;
      }
      onUpdate(easing(progress));
      frame = requestAnimationFrame(step);
    };
    onUpdate(0);
    frame = requestAnimationFrame(step);
  });
}

/** Whether the player asked the system for less motion. Tweens can then take no time. */
export function prefersReducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches;
}
