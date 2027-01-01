export const SPEEDS = [0.5, 1, 2, 4] as const;

export interface Playback {
  readonly isPlaying: boolean;
  /** 1 is normal. */
  readonly speed: number;
  /** Where a jump goes, until its picture is there. */
  readonly target?: number | undefined;
}

/** How long the picture stays after the animation of a move, in milliseconds. */
const REST = 600;

/** A jump waits this long for the picture of the one before, in milliseconds. */
const PATIENCE = 250;

/** Plays a recorded match step by step. Each step waits until the one before was shown. */
export class Player {
  readonly #show: (revision: number, speed: number) => void;
  readonly #onChange: (playback: Playback) => void;
  #state: Playback = { isPlaying: false, speed: 1 };
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** Runs while the picture of a jump is on its way. */
  #jumping: ReturnType<typeof setTimeout> | undefined;
  /** What was sent for it. The newest place, in `target`, can be another one already. */
  #sent = 0;

  constructor(
    show: (revision: number, speed: number) => void,
    onChange: (playback: Playback) => void,
  ) {
    this.#show = show;
    this.#onChange = onChange;
  }

  play(revision: number): void {
    this.stop();
    this.#change({ isPlaying: true });
    this.#show(revision + 1, this.#state.speed);
  }

  stop(): void {
    clearTimeout(this.#timer);
    clearTimeout(this.#jumping);
    this.#jumping = undefined;
    const { isPlaying, target } = this.#state;
    if (isPlaying || target !== undefined) this.#change({ isPlaying: false, target: undefined });
  }

  /** Shows one revision, and stops. Of many quick ones, such as from a slider, only the newest counts. */
  jump(revision: number): void {
    clearTimeout(this.#timer);
    this.#change({ isPlaying: false, target: revision });
    if (this.#jumping === undefined) this.#send(revision);
  }

  #send(revision: number): void {
    this.#sent = revision;
    this.#show(revision, this.#state.speed);
    this.#jumping = setTimeout(() => {
      this.#goOn();
    }, PATIENCE);
  }

  /** Goes to the newest place, or ends the jump when it is there. */
  #goOn(): void {
    clearTimeout(this.#jumping);
    this.#jumping = undefined;
    const { target } = this.#state;
    if (target !== undefined && target !== this.#sent) this.#send(target);
    else this.#change({ target: undefined });
  }

  setSpeed(speed: number): void {
    this.#change({ speed });
  }

  /** Reports that the picture of a revision is complete. */
  handleShown(revision: number, lastRevision: number): void {
    if (this.#jumping !== undefined && revision === this.#sent) this.#goOn();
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
