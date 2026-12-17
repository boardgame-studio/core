import {
  readMessageFromGame,
  wrapMessage,
  type FromGame,
  type GameInfo,
  type MatchReport,
  type MatchSettings,
  type ToGame,
} from '@boardgame-studio/studio-protocol';

export interface GameState {
  /** `null` until the page has loaded the game. */
  readonly game: GameInfo | null;
  /** The settings of the running match, or `null`. */
  readonly settings: MatchSettings | null;
  readonly match: MatchReport | null;
  /** Why the last request was not possible. */
  readonly refusal: string | null;
  /** A bug in the code of the game. */
  readonly failure: { readonly message: string; readonly stack: string | null } | null;
}

const START: GameState = { game: null, settings: null, match: null, refusal: null, failure: null };

/** Talks to the page that runs the game, and remembers what it said. */
export class GameConnection {
  /** The address of the page. */
  readonly url: string;
  readonly #origin: string;
  readonly #listeners = new Set<() => void>();
  #state = START;
  #frame: HTMLIFrameElement | null = null;
  #commit: string | null = null;

  constructor(origin: string) {
    this.#origin = origin;
    this.url = `${origin}/bgs/game`;
  }

  /** For `useSyncExternalStore`. */
  readonly getState = (): GameState => this.#state;

  /** For `useSyncExternalStore`. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** Uses a frame until the returned function is called. */
  readonly attach = (frame: HTMLIFrameElement | null): (() => void) => {
    const receive = ({ origin, source, data }: MessageEvent<unknown>) => {
      if (origin !== this.#origin || source !== this.#frame?.contentWindow) return;
      const read = readMessageFromGame(data);
      if (read?.ok) this.#handle(read.message);
      else if (read) this.#change({ failure: { message: read.problem, stack: null } });
    };
    this.#frame = frame;
    window.addEventListener('message', receive);
    return () => {
      window.removeEventListener('message', receive);
      this.#frame = null;
      this.#change({ ...START, settings: this.#state.settings });
    };
  };

  /** Starts a match, and ends the one before. `commit` names the exact code, when it is known. */
  start(settings: MatchSettings, commit: string | null): void {
    this.#commit = commit;
    this.#change({ settings, match: null, refusal: null, failure: null });
    this.#send({ type: 'start', settings, commit });
  }

  leave(): void {
    this.#change({ settings: null, match: null, refusal: null, failure: null });
    this.#send({ type: 'leave' });
  }

  #handle(message: FromGame): void {
    switch (message.type) {
      case 'ready': {
        const { settings } = this.#state;
        this.#change({ game: message.game, match: null, refusal: null, failure: null });
        // The page was loaded again during a match.
        if (settings) this.start(settings, this.#commit);
        return;
      }
      case 'match':
        // A late message of a match that the developer has left already.
        if (this.#state.settings) this.#change({ match: message.match });
        return;
      case 'refused':
        this.#change({
          refusal: message.message,
          settings: this.#state.match && this.#state.settings,
        });
        return;
      case 'failed':
        this.#change({ failure: { message: message.message, stack: message.stack } });
    }
  }

  #send(message: ToGame): void {
    this.#frame?.contentWindow?.postMessage(wrapMessage(message), this.#origin);
  }

  #change(changes: Partial<GameState>): void {
    this.#state = { ...this.#state, ...changes };
    for (const listener of [...this.#listeners]) listener();
  }
}
