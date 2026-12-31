import { toGain } from './effects.js';

/** One track, as long as it plays. */
interface Track {
  readonly id: string;
  readonly player: HTMLAudioElement;
  readonly gain: GainNode;
  /** Settles when it plays, or when it cannot now. */
  readonly started: Promise<void>;
}

/** How long one track fades out while the next one fades in, in seconds. */
const FADE = 1.5;

/**
 * Plays one track in a loop. The browser reads the file while it plays, because a whole track in
 * memory would take many megabytes.
 */
export class Music {
  readonly #context: AudioContext;
  readonly #output: AudioNode;
  readonly #findUrl: (id: string) => string | undefined;
  readonly #onProblem: (id: string) => void;
  #track: Track | null = null;
  #isPaused = true;

  constructor(
    context: AudioContext,
    output: AudioNode,
    findUrl: (id: string) => string | undefined,
    onProblem: (id: string) => void,
  ) {
    this.#context = context;
    this.#output = output;
    this.#findUrl = findUrl;
    this.#onProblem = onProblem;
  }

  /** Changes the track. With `null`, the music fades out. */
  choose(id: string | null, volume = 1): void {
    if (id === (this.#track?.id ?? null)) {
      if (this.#track) this.#fade(this.#track, toGain(volume));
      return;
    }
    const old = this.#track;
    this.#track = null;
    if (old) {
      this.#fade(old, 0);
      setTimeout(() => {
        end(old);
      }, FADE * 1000);
    }
    const url = id === null ? undefined : this.#findUrl(id);
    if (id === null || url === undefined) return;
    const player = new Audio();
    // Nothing loads while the music is off.
    player.preload = 'none';
    player.crossOrigin = 'anonymous';
    player.src = url;
    player.loop = true;
    player.addEventListener('error', () => {
      this.#onProblem(id);
    });
    const gain = this.#context.createGain();
    gain.gain.value = 0;
    this.#context.createMediaElementSource(player).connect(gain).connect(this.#output);
    const started = new Promise<void>((resolve) => {
      for (const type of ['playing', 'error']) {
        player.addEventListener(
          type,
          () => {
            resolve();
          },
          { once: true },
        );
      }
    });
    this.#track = { id, player, gain, started };
    this.#fade(this.#track, toGain(volume));
    this.setPaused(this.#isPaused);
  }

  /** Settles when the track plays. Without a track that should play, it does so at once. */
  get started(): Promise<void> {
    return this.#isPaused || !this.#track ? Promise.resolve() : this.#track.started;
  }

  setPaused(isPaused: boolean): void {
    this.#isPaused = isPaused;
    const player = this.#track?.player;
    if (!player) return;
    if (isPaused) player.pause();
    // It is refused before the first tap, and asked for again then. A missing file has its own event.
    else player.play().catch(() => undefined);
  }

  stop(): void {
    if (this.#track) end(this.#track);
    this.#track = null;
  }

  #fade({ gain }: Track, target: number): void {
    const { currentTime } = this.#context;
    gain.gain.cancelScheduledValues(currentTime);
    gain.gain.setTargetAtTime(target, currentTime, FADE / 4);
  }
}

function end({ player, gain }: Track): void {
  player.pause();
  player.removeAttribute('src');
  gain.disconnect();
}
