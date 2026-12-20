import type {
  CommandRefused,
  HostMessage,
  RendererMessage,
  RendererUpdate,
} from '@boardgame-studio/renderer-protocol';

/**
 * Plays the part of a renderer: it keeps the messages of the runtime, and reports each update as
 * shown at once.
 */
export class FakeRenderer {
  readonly updates: RendererUpdate[] = [];
  readonly refusals: CommandRefused[] = [];
  /** With `true`, an update is shown only with `finish`. */
  isSlow = false;
  #receive: ((message: RendererMessage) => void) | null = null;
  #unshown: number[] = [];

  /** Give it to the runtime as `send`. */
  readonly send = (message: HostMessage): void => {
    if (message.type === 'refused') {
      this.refusals.push(message);
      return;
    }
    this.updates.push(message);
    if (this.isSlow) this.#unshown.push(message.revision);
    else this.#receive?.({ type: 'shown', revision: message.revision });
  };

  /** Connects the messages of the renderer to the runtime. */
  connect(receive: (message: RendererMessage) => void): void {
    this.#receive = receive;
  }

  finish(): void {
    for (const revision of this.#unshown.splice(0)) {
      this.#receive?.({ type: 'shown', revision });
    }
  }

  get update(): RendererUpdate {
    const update = this.updates.at(-1);
    if (!update) throw new Error('There is no update yet.');
    return update;
  }

  #commands = 0;

  /** Sends a command for the revision of the last update. Returns its ID. */
  play(command: unknown, commandId = `fake-${String(++this.#commands)}`): string {
    this.#receive?.({ type: 'command', revision: this.update.revision, commandId, command });
    return commandId;
  }
}

/** Lets waiting promises continue. */
export async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn++) await Promise.resolve();
}

/** A clock that moves only when a test says so. */
export class FakeClock {
  #now = 0;
  #jobs: { readonly at: number; readonly callback: () => void }[] = [];

  now(): number {
    return this.#now;
  }

  schedule(callback: () => void, milliseconds: number): () => void {
    const job = { at: this.#now + milliseconds, callback };
    this.#jobs.push(job);
    return () => {
      this.#jobs = this.#jobs.filter((other) => other !== job);
    };
  }

  get jobs(): number {
    return this.#jobs.length;
  }

  async advance(milliseconds: number): Promise<void> {
    const end = this.#now + milliseconds;
    for (;;) {
      await settle();
      const [next] = this.#jobs.toSorted((a, b) => a.at - b.at);
      if (!next || next.at > end) break;
      this.#now = next.at;
      this.#jobs = this.#jobs.filter((job) => job !== next);
      next.callback();
    }
    this.#now = end;
  }
}
