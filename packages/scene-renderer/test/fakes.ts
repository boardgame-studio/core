import {
  findNode,
  type GamePresentationModel,
  type InteractionIntent,
  type PresentationEffect,
} from '@boardgame-studio/presentation-contract';

/** Keeps the pictures instead of drawing them. */
export class FakeDrawer {
  readonly pictures: {
    readonly model: GamePresentationModel;
    readonly effect: PresentationEffect | null;
  }[] = [];
  readonly sizes: unknown[] = [];
  listener: ((intent: InteractionIntent) => void) | null = null;
  /** With `true`, an animation ends only with `finish`. */
  isSlow = false;
  #finish: (() => void)[] = [];

  render(model: GamePresentationModel, effect: PresentationEffect | null = null): Promise<void> {
    this.finish();
    this.pictures.push({ model, effect });
    if (!this.isSlow || !effect) return Promise.resolve();
    return new Promise((resolve) => this.#finish.push(resolve));
  }

  finish(): void {
    for (const resolve of this.#finish.splice(0)) resolve();
  }

  onIntent(listener: (intent: InteractionIntent) => void): () => void {
    this.listener = listener;
    return () => {
      this.listener = null;
    };
  }

  mount(): Promise<void> {
    return Promise.resolve();
  }

  destroy(): Promise<void> {
    this.listener = null;
    return Promise.resolve();
  }

  resize(size: unknown): void {
    this.sizes.push(size);
  }

  get model(): GamePresentationModel {
    const picture = this.pictures.at(-1);
    if (!picture) throw new Error('There is no picture yet.');
    return picture.model;
  }

  textOf(id: string): string | null {
    const node = findNode(this.model, id);
    return node && 'text' in node ? node.text : null;
  }

  activate(nodeId: string): void {
    this.listener?.({ type: 'activate', nodeId });
  }

  select(nodeId: string): void {
    this.listener?.({ type: 'select', nodeId });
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

/** A host for tests, with an element of a fixed size that can change. */
export function createHost(size = { width: 1280, height: 720 }) {
  const element = { clientWidth: size.width, clientHeight: size.height } as HTMLElement;
  let onSize: (() => void) | null = null;
  const notices: string[] = [];
  return {
    host: {
      element,
      label: 'A game',
      assets: {},
      getAnimationSpeed: () => 1,
      reportNotice: (message: string) => notices.push(message),
    },
    notices,
    observeSize: (_element: HTMLElement, listener: () => void) => {
      onSize = listener;
      return () => {
        onSize = null;
      };
    },
    resize: (width: number, height: number) => {
      Object.assign(element, { clientWidth: width, clientHeight: height });
      onSize?.();
    },
  };
}
