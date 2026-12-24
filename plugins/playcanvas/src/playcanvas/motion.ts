/** Eases time from 0 to 1. */
export type Easing = (time: number) => number;

export const linear: Easing = (time) => time;
export const easeOut: Easing = (time) => 1 - (1 - time) ** 3;
export const easeInOut: Easing = (time) =>
  time < 0.5 ? 4 * time ** 3 : 1 - (-2 * time + 2) ** 3 / 2;
/** Goes a little too far and comes back, as a thing that is put down with weight. */
export const easeBack: Easing = (time) => 1 + 2.4 * (time - 1) ** 3 + 1.4 * (time - 1) ** 2;
/** Falls and bounces. */
export const bounce: Easing = (time) => {
  if (time < 0.5) return (time / 0.5) ** 2;
  if (time < 0.8) return 1 - 0.14 * (1 - ((time - 0.65) / 0.15) ** 2);
  return 1 - 0.04 * (1 - ((time - 0.9) / 0.1) ** 2);
};

export interface MotionOptions {
  /** In milliseconds, at the normal speed. */
  readonly duration: number;
  /** In milliseconds. The step at 0 shows at once. */
  readonly delay?: number;
  readonly easing?: Easing;
}

interface Running {
  readonly step: (value: number) => void;
  readonly duration: number;
  readonly easing: Easing;
  readonly done: () => void;
  /** Below 0 while it waits. */
  time: number;
}

/** Every movement of a stage. It follows the animation speed of the host. */
export class Motion {
  readonly #running = new Set<Running>();
  readonly #speed: () => number;

  /** At the speed `Infinity` each movement is over at once. */
  constructor(speed: () => number) {
    this.#speed = speed;
  }

  get isMoving(): boolean {
    return this.#running.size > 0;
  }

  /** Calls `step` with eased values from 0 to 1. Resolves when the movement is over. */
  play(step: (value: number) => void, options: MotionOptions): Promise<void> {
    const { duration, delay = 0, easing = easeInOut } = options;
    if (this.#speed() === Infinity) {
      step(1);
      return Promise.resolve();
    }
    step(easing(0));
    return new Promise((done) => {
      this.#running.add({ step, duration, easing, done, time: -delay });
    });
  }

  /** Moves the time on, in milliseconds. The stage calls it for each picture. */
  advance(elapsed: number): void {
    const passed = elapsed * Math.max(this.#speed(), 0.05);
    for (const running of [...this.#running]) {
      running.time += passed;
      if (running.time < 0) continue;
      const isOver = running.time >= running.duration;
      running.step(isOver ? 1 : running.easing(running.time / running.duration));
      if (!isOver) continue;
      this.#running.delete(running);
      running.done();
    }
  }

  /** Puts everything at its end now, such as before the next update. */
  finish(): void {
    for (const running of [...this.#running]) {
      this.#running.delete(running);
      running.step(1);
      running.done();
    }
  }
}
