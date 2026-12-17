import {
  readMessageToGame,
  wrapMessage,
  type FromGame,
  type ToGame,
} from '@boardgame-studio/studio-protocol';

/** Talks to the Studio, which contains this page in a frame. */
export class StudioLink {
  readonly #studioOrigin: string;

  constructor(studioOrigin: string) {
    this.#studioOrigin = studioOrigin;
  }

  send(message: FromGame): void {
    // Only the Studio may read it, also when another website puts this page into a frame.
    window.parent.postMessage(wrapMessage(message), this.#studioOrigin);
  }

  onMessage(listener: (message: ToGame) => void): void {
    window.addEventListener('message', ({ origin, source, data }) => {
      if (origin !== this.#studioOrigin || source !== window.parent) return;
      const read = readMessageToGame(data);
      if (read?.ok) listener(read.message);
      else if (read) this.send({ type: 'refused', message: read.problem });
    });
  }
}
