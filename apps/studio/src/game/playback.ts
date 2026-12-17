export const SPEEDS = [0.5, 1, 2, 4] as const;

export interface Playback {
  readonly isPlaying: boolean;
  /** 1 is normal. */
  readonly speed: number;
}

/** How long the picture stays after the animation of a move, in milliseconds. */
const REST = 600;

/** Plays a recorded match step by step. Each step waits until the one before was shown. */
export class Player {
  readonly #show: (revision: number, speed: number) => void;
  readonly #onChange: (playback: Playback) => void;
  #state: Playback = { isPlaying: false, speed: 1 };
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    show: (revision: number, speed: number) => void,
    onChange: (playback: Playback) => void,
  ) {
    this.#show = show;
    this.#onChange = onChange;
  }

  play(revision: number): void {
    this.#change({ isPlaying: true });
    this.#show(revision + 1, this.#state.speed);
  }

  stop(): void {
    clearTimeout(this.#timer);
    if (this.#state.isPlaying) this.#change({ isPlaying: false });
  }

  /** Shows one revision, and stops. */
  jump(revision: number): void {
    this.stop();
    this.#show(revision, this.#state.speed);
  }

  setSpeed(speed: number): void {
    this.#change({ speed });
  }

  /** Reports that the picture of a revision is complete. */
  handleShown(revision: number, lastRevision: number): void {
    if (!this.#state.isPlaying) return;
    clearTimeout(this.#timer);
    if (revision >= lastRevision) {
      this.stop();
      return;
    }
    this.#timer = setTimeout(() => {
      this.#show(revision + 1, this.#state.speed);
    }, REST / this.#state.speed);
  }

  #change(changes: Partial<Playback>): void {
    this.#state = { ...this.#state, ...changes };
    this.#onChange(this.#state);
  }
}
