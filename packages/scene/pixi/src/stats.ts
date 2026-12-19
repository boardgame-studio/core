/** How much work the renderer has. All times are in milliseconds. */
export interface RendererStats {
  /** The average time to draw one of the last frames, without the work of the graphics card. */
  readonly frameTime: number;
  /** The longest time of these frames. */
  readonly longestFrameTime: number;
  /** The time to prepare the newest model, before it was drawn. */
  readonly updateTime: number;
  /** The number of nodes in the newest model. */
  readonly nodeCount: number;
  /** The number of images and texts in the memory of the graphics card. */
  readonly textureCount: number;
}

/** Remembers the last durations. */
export class FrameTimes {
  static readonly #LIMIT = 60;
  #times: number[] = [];

  /** Measures how long an action takes. */
  measure(action: () => void): void {
    const start = performance.now();
    action();
    this.#times = [...this.#times.slice(1 - FrameTimes.#LIMIT), performance.now() - start];
  }

  get average(): number {
    const sum = this.#times.reduce((total, time) => total + time, 0);
    return this.#times.length === 0 ? 0 : sum / this.#times.length;
  }

  get longest(): number {
    return Math.max(0, ...this.#times);
  }
}
