import type { SavedMatch } from '@boardgame-studio/core-engine';
import {
  getGameHost,
  readMessageFromGame,
  wrapMessage,
  type CommandProblem,
  type FromGame,
  type GameInfo,
  type MatchReport,
  type MatchSettings,
  type ToGame,
} from '@boardgame-studio/studio-protocol';

import type { SaveKey } from '../api/client.js';
import type { AnalysisState } from '../panels/analysis.js';
import { Player, type Playback } from './playback.js';
import { onSoundChange, readVolumes } from '../sound/volumes.js';

export interface GameState {
  /** The address of the page that runs the game. */
  readonly url: string;
  /** `null` until the page has loaded the game for the first time. */
  readonly game: GameInfo | null;
  /** The settings of the running match, or `null`. */
  readonly settings: MatchSettings | null;
  readonly match: MatchReport | null;
  /** Where the Studio keeps the running match, or `null` when it does not. */
  readonly playtest: SaveKey | null;
  /** The player whose picture stays on the screen, or `null` when it follows the turns. */
  readonly viewer: string | null;
  /** Why the last match could not start. An earlier match continues. */
  readonly refusal: string | null;
  /** What the developer should know, such as the IDs of broken assets. */
  readonly notices: readonly string[];
  /** A bug in the code of the game. The match has stopped. */
  readonly failure: { readonly message: string; readonly stack: string | null } | null;
  /** How a recorded match plays. */
  readonly playback: Playback;
  /** The numbers of the replay, from when the designer asks for them, or `null`. */
  readonly analysis: AnalysisState | null;
  /** The playtest from before a replay comes back. */
  readonly isReturning: boolean;
  /** Says that the page does not answer, for example because of an endless loop. */
  readonly isStuck: boolean;
  /** The renderer that the developer has chosen, or `null` for the default of the game. */
  readonly renderer: string | null;
}

/** A playtest that waits while the designer watches a replay. */
interface Waiting extends Pick<GameState, 'settings' | 'viewer' | 'playtest'> {
  /** The id of what played it: the game itself, or one of its builds. */
  readonly played: string;
  readonly settings: MatchSettings;
  readonly saved: SavedMatch;
  readonly isPaused: boolean;
}

/**
 * The place for the playtest that waits. A page holds one match, so a replay takes the place of the
 * playtest. A replay of another build even has a page and a connection of its own, so the
 * connections of a game share this.
 */
export interface Shelf {
  waiting: Waiting | null;
  /** Whether a replay is about to open, so that the playtest must wait also on a page that is new. */
  isHeld: boolean;
}

const NO_MATCH = {
  match: null,
  analysis: null,
  refusal: null,
  notices: [],
  failure: null,
} as const;

/** In milliseconds. */
const PING_INTERVAL = 2000;
/** So many questions without an answer mean that the page is stuck. */
const LOST_PINGS = 3;

/** Talks to the page that runs the game, and remembers what it said. */
export class GameConnection {
  readonly #port: string;
  readonly #id: string;
  readonly #played: string;
  readonly #shelf: Shelf;
  readonly #listeners = new Set<() => void>();
  #state: GameState;
  #frame: HTMLIFrameElement | null = null;
  readonly #player = new Player(
    (revision, speed) => {
      this.#send({ type: 'show', revision, speed });
    },
    (playback) => {
      this.#change({ playback });
    },
  );
  /** Grows with each page that was stuck. */
  #pageNumber = 1;
  /** Questions without an answer since the page said something. `null` until it has said something. */
  #openPings: number | null = null;
  /** What applies as soon as the game page has started the match. */
  #next: Pick<GameState, 'settings' | 'viewer' | 'playtest'> | null = null;
  /** The match that the page was asked for, until it answers. A page that still loads hears nothing. */
  #asked: ToGame | null = null;
  /** Waits for the answers to commands. */
  readonly #waiting = new Map<number, (problem: CommandProblem | null) => void>();
  #lastCommand = 0;
  /** From the settings of the local server. The game page has a default without it. */
  #botTimeLimit: number | null = null;

  /** Applies to the next match. */
  setBotTimeLimit(milliseconds: number): void {
    this.#botTimeLimit = milliseconds;
  }

  #limits(): { botTimeLimit?: number } {
    return this.#botTimeLimit === null ? {} : { botTimeLimit: this.#botTimeLimit };
  }

  /**
   * `port` is the port of the Studio, and `id` names the game. `played` is the id of what the page
   * runs: the game itself, or one of its builds. The connections of a game share a `shelf`.
   */
  constructor(
    port: string,
    id: string,
    played: string,
    shelf: Shelf = { waiting: null, isHeld: false },
  ) {
    this.#port = port;
    this.#id = id;
    this.#played = played;
    this.#shelf = shelf;
    this.#state = {
      url: this.#getUrl(),
      game: null,
      settings: null,
      playtest: null,
      isReturning: false,
      isStuck: false,
      viewer: null,
      playback: { isPlaying: false, speed: 1 },
      renderer: null,
      ...NO_MATCH,
    };
  }

  /** The local key of the game: it names the game in the addresses of the Studio. */
  get id(): string {
    return this.#id;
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
      if (read === null) return;
      this.#openPings = 0;
      if (this.#state.isStuck) this.#change({ isStuck: false });
      if (read.ok) this.#handle(read.message);
      else this.#change({ failure: { message: read.problem, stack: null } });
    };
    this.#frame = frame;
    this.#openPings = null;
    window.addEventListener('message', receive);
    const timer = setInterval(() => {
      this.#ping();
    }, PING_INTERVAL);
    const stopListening = onSoundChange(() => {
      this.#sendVolumes();
    });
    return () => {
      stopListening();
      clearInterval(timer);
      window.removeEventListener('message', receive);
      this.#frame = null;
    };
  };

  /**
   * Starts a match, and ends the one before. With `saved`, it continues that match. `playtest` says
   * where the Studio keeps it.
   */
  start(
    settings: MatchSettings,
    saved: SavedMatch | null = null,
    playtest: SaveKey | null = null,
  ): void {
    this.#shelf.waiting = null;
    const from = saved && ({ saved, how: 'load' } as const);
    this.#next = { settings, viewer: null, playtest };
    // A computer player must not move before the developer has seen the loaded position.
    this.#ask({
      type: 'start',
      settings,
      from,
      viewer: null,
      isPaused: from !== null,
      renderer: this.#state.renderer,
      sound: readVolumes(),
      ...this.#limits(),
    });
  }

  /**
   * Chooses the renderer of the next matches, or the default with `null`. A running match or replay
   * continues from where it is, with the new renderer.
   */
  setRenderer(renderer: string | null): void {
    if (renderer === this.#state.renderer) return;
    this.#change({ renderer });
    const { game } = this.#state;
    if (game) {
      if (renderer === null) localStorage.removeItem(rendererKey(this.#id));
      else localStorage.setItem(rendererKey(this.#id), renderer);
    }
    this.resume();
  }

  /** Continues the match from its last position, for example after a bug has stopped it. */
  resume(): void {
    const { settings, viewer, match, playtest } = this.#state;
    if (!settings) return;
    if (match?.replay) {
      this.#openReplay(settings, match.saved, match.revision, viewer);
      return;
    }
    const from = match && ({ saved: match.saved, how: 'repeat' } as const);
    this.#next = { settings, viewer, playtest };
    this.#ask({
      type: 'start',
      settings,
      from,
      viewer,
      isPaused: match?.isPaused ?? false,
      renderer: this.#state.renderer,
      sound: readVolumes(),
      ...this.#limits(),
    });
  }

  /** Opens a recorded match as a replay, at the start or at another revision. A playtest waits. */
  watch(settings: MatchSettings, saved: SavedMatch, revision = 0): void {
    this.setAside();
    this.#shelf.isHeld = false;
    // It was about the match before.
    this.#change({ refusal: null });
    this.#openReplay(settings, saved, revision, null);
  }

  /** Remembers the running playtest, to go on with it after a replay. One that is over is not. */
  setAside(): void {
    const { settings, viewer, playtest, match } = this.#state;
    if (!settings || !match || match.replay || match.result) return;
    const { saved, isPaused } = match;
    this.#shelf.waiting = { played: this.#played, settings, viewer, playtest, saved, isPaused };
  }

  /** After a replay that could not open. The refusal stays on the screen. */
  returnToPlaytest(): void {
    this.#takeBack();
  }

  /** Goes on with the playtest that waits, if this page played it. */
  #takeBack(): void {
    const { waiting } = this.#shelf;
    if (this.#shelf.isHeld || waiting?.played !== this.#played) return;
    this.#shelf.waiting = null;
    const { settings, viewer, playtest, saved, isPaused } = waiting;
    this.#next = { settings, viewer, playtest };
    this.#change({ isReturning: true });
    this.#ask({
      type: 'start',
      settings,
      // As after a change of the code, which can have come during the replay.
      from: { saved, how: 'repeat' },
      viewer,
      isPaused,
      renderer: this.#state.renderer,
      sound: readVolumes(),
      ...this.#limits(),
    });
  }

  #openReplay(
    settings: MatchSettings,
    saved: SavedMatch,
    revision: number,
    viewer: string | null,
  ): void {
    this.#player.stop();
    this.#next = { settings, viewer, playtest: null };
    this.#ask({
      type: 'replay',
      settings,
      saved,
      revision,
      viewer,
      renderer: this.#state.renderer,
      sound: readVolumes(),
    });
  }

  /** Shows one revision of a recorded match. */
  showRevision(revision: number): void {
    this.#player.jump(revision);
  }

  /** Measures the replay at each revision. It goes on meanwhile. */
  readonly analyze = (): void => {
    this.#change({ analysis: { result: null, problem: null } });
    this.#send({ type: 'analyze' });
  };

  setPlaying(isPlaying: boolean): void {
    const { match } = this.#state;
    if (isPlaying && match) this.#player.play(match.revision);
    else this.#player.stop();
  }

  setSpeed(speed: number): void {
    this.#player.setSpeed(speed);
  }

  /** Takes back the last command. Computer players wait then. */
  undo(): void {
    this.#send({ type: 'undo' });
  }

  /** Stops computer players and time limits, or lets them continue. */
  setPaused(isPaused: boolean): void {
    this.#send({ type: 'pause', isPaused });
  }

  /** Keeps the picture of one player. With `null`, the picture follows the turns. */
  setViewer(viewer: string | null): void {
    this.#change({ viewer });
    this.#send({ type: 'view', viewer });
  }

  /** Sends a command as any player. Returns why it was refused, or `null`. */
  submit(player: string, command: unknown): Promise<CommandProblem | null> {
    const id = ++this.#lastCommand;
    return new Promise((resolve) => {
      this.#waiting.set(id, resolve);
      this.#send({ type: 'command', id, player, command });
    });
  }

  /** Ends the match. After a replay, the playtest from before goes on. */
  leave(): void {
    const isReplay = Boolean(this.#state.match?.replay);
    if (!isReplay) this.#shelf.waiting = null;
    this.#player.stop();
    this.#next = null;
    this.#asked = null;
    this.#change({ settings: null, playtest: null, ...NO_MATCH });
    this.#send({ type: 'leave' });
    if (isReplay) this.#takeBack();
  }

  /** Replaces a page that is stuck. The match continues from its last known revision. */
  replacePage(): void {
    // The browser would run a new page of the same website in the process that is stuck.
    this.#pageNumber++;
    // The match that made the page stuck would do it again.
    this.#asked = null;
    this.#change({ url: this.#getUrl(), isStuck: false });
  }

  get #origin(): string {
    return `http://${getGameHost(this.#played, this.#pageNumber)}:${this.#port}`;
  }

  #getUrl(): string {
    return `${this.#origin}/bgs/game`;
  }

  #ping(): void {
    if (this.#openPings === null) return;
    this.#openPings++;
    if (this.#openPings > LOST_PINGS && !this.#state.isStuck) this.#change({ isStuck: true });
    this.#send({ type: 'ping' });
  }

  #handle(message: FromGame): void {
    const { settings } = this.#state;
    switch (message.type) {
      case 'ready':
        this.#change({
          game: message.game,
          renderer: restoreRenderer(this.#id, message.game),
          refusal: null,
          notices: [],
          failure: null,
        });
        if (this.#asked) this.#send(this.#asked);
        // The page was loaded again during a match, because the code has changed.
        else if (settings) this.resume();
        else this.#takeBack();
        return;
      case 'started':
        if (this.#next) {
          const { isReturning, refusal } = this.#state;
          this.#change({
            ...this.#next,
            ...NO_MATCH,
            refusal: isReturning ? refusal : null,
            isReturning: false,
          });
        }
        this.#next = null;
        this.#asked = null;
        return;
      case 'match':
        // It can be a late message of a match that the developer has left already.
        if (settings) {
          const usedSound = this.#state.match?.usesSound ?? false;
          this.#change({ match: message.match });
          // The designer can have changed them while the match opened.
          if (!usedSound) this.#sendVolumes();
        }
        return;
      case 'refused':
        this.#next = null;
        this.#asked = null;
        // The match from before goes on, so nothing waits.
        if (message.hasMatch) this.#shelf.waiting = null;
        this.#change({
          ...(!message.hasMatch && { settings: null, playtest: null, ...NO_MATCH }),
          refusal: message.message,
          isReturning: false,
        });
        return;
      case 'notice':
        this.#change({ notices: [...this.#state.notices, message.message] });
        return;
      case 'failed':
        this.#asked = null;
        this.#change({ failure: { message: message.message, stack: message.stack } });
        return;
      case 'answer':
        this.#waiting.get(message.id)?.(message.problem);
        this.#waiting.delete(message.id);
        return;
      case 'analysis':
        // It can be late, after the designer has left the replay.
        if (this.#state.analysis) {
          this.#change({ analysis: { result: message.analysis, problem: message.problem } });
        }
        return;
      case 'shown':
        this.#player.handleShown(message.revision, this.#state.match?.replay?.lastRevision ?? 0);
        return;
      case 'pong':
    }
  }

  /** Only a match that uses sound hears them: an older game does not know the message. */
  #sendVolumes(): void {
    if (this.#state.match?.usesSound) this.#send({ type: 'sound', sound: readVolumes() });
  }

  /** Asks for a match. The page gets it again when it has loaded, if it could not hear it. */
  #ask(message: ToGame): void {
    this.#asked = message;
    this.#send(message);
  }

  #send(message: ToGame): void {
    this.#frame?.contentWindow?.postMessage(wrapMessage(message), this.#origin);
  }

  #change(changes: Partial<GameState>): void {
    this.#state = { ...this.#state, ...changes };
    for (const listener of [...this.#listeners]) listener();
  }
}

/**
 * Stored choices are kept by the local key of the game, not by the id in its rules, so that two games
 * with the same id keep their own choices.
 */
function rendererKey(id: string): string {
  return `bgs:renderer:${id}`;
}

/** The renderer that the developer chose last time, as long as the game still has it. */
function restoreRenderer(id: string, game: GameInfo): string | null {
  const stored = localStorage.getItem(rendererKey(id));
  const found = game.renderers.some(({ name, kind }) => name === stored && kind === 'browser');
  return found ? stored : null;
}
