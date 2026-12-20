import {
  createRandom,
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerAgent,
  type PlayerId,
  type SeededRandom,
} from '@boardgame-studio/sdk';
import {
  createSession,
  GameSession,
  MatchTimer,
  type Clock,
  type MatchSetup,
  type SubmitOptions,
  type SubmitResult,
} from '@boardgame-studio/core-engine';
import { systemClock } from './clock.js';

export interface MatchLoopOptions<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>;
  /** A new match, or a session to continue. */
  readonly setup: MatchSetup | GameSession<State, Command, Event, View, Options, PlayerEvent>;
  /** The seats of computer players. */
  readonly agents?: Readonly<Record<PlayerId, CancellableAgent<View, Command>>>;
  /** How long a computer player waits before a move, so that people can follow. The default is 600. */
  readonly agentDelay?: number;
  /**
   * How long a computer player may think about one move, in milliseconds, unless the agent names its
   * own `timeLimit`. After that the loop plays a random legal move for it. The default is 5000.
   */
  readonly agentTimeLimit?: number;
  /** How long the loop waits for a change to be shown, in milliseconds. The default is 10 000. */
  readonly shownTimeout?: number;
  readonly clock?: Clock;
  /**
   * Shows a change to whoever looks. Returns `waitUntilShown` of the revision, called before the
   * picture is sent, or `null` when nobody looks now. The match goes on when the promise resolves.
   */
  readonly show: (events: readonly Event[]) => Promise<void> | null;
  /** Called when a change has been shown and the agents were asked, and after a pause ends. */
  readonly onSettled?: () => void;
  /** Called after every change of the match, and after a pause starts or ends. */
  readonly onChange?: () => void;
  /** Receives what the developer should know, such as a computer player that was too slow. */
  readonly onNotice?: (message: string) => void;
  /** Receives a bug in the game or an agent. The loop has stopped then. */
  readonly onError: (error: unknown) => void;
}

/** The time a computer player may think about one move, unless it or the host says otherwise. */
export const DEFAULT_AGENT_TIME_LIMIT = 5000;

/**
 * An agent of a host can have `cancel`, which the loop calls with the player whose time is over, for
 * example to stop a worker that still searches.
 */
export interface CancellableAgent<View, Command> extends PlayerAgent<View, Command> {
  cancel?(playerId: PlayerId): void;
}

const TIMED_OUT = Symbol('timed out');

/** A revision that has not been reported as shown yet. */
interface Waiting {
  readonly revision: number;
  readonly resolve: () => void;
}

/**
 * Runs a match: it asks computer players, keeps the time limits, and waits until each change is shown
 * before the match goes on. It knows no screens and no protocol, so any host can use it: one device,
 * a batch of simulations, or a server.
 */
export class MatchLoop<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly #options: MatchLoopOptions<State, Command, Event, View, Options, PlayerEvent>;
  readonly #session: GameSession<State, Command, Event, View, Options, PlayerEvent>;
  readonly #agents: ReadonlyMap<PlayerId, CancellableAgent<View, Command>>;
  readonly #startRevision: number;
  readonly #randoms = new Map<PlayerId, SeededRandom>();
  readonly #clock: Clock;
  /** Removes everything that could still call the loop. */
  readonly #cleanups = new Set<() => void>();
  #state: 'new' | 'running' | 'stopped' = 'new';
  #timer: MatchTimer<Event> | null = null;
  #isPaused = false;
  #waiting: Waiting[] = [];

  /** Creates the match. Throws a `PlatformError` when the setup or the agents do not fit. */
  constructor(options: MatchLoopOptions<State, Command, Event, View, Options, PlayerEvent>) {
    const { game, setup, agents = {}, clock = systemClock } = options;
    this.#options = options;
    this.#session = setup instanceof GameSession ? setup : createSession(game, setup);
    this.#startRevision = this.#session.revision;
    this.#agents = new Map(Object.entries(agents));
    this.#clock = {
      now: () => clock.now(),
      schedule: (callback, milliseconds) =>
        clock.schedule(() => {
          this.guard(callback);
        }, milliseconds),
    };
    const stranger = [...this.#agents.keys()].find((id) => !this.#session.players.includes(id));
    if (stranger !== undefined) {
      throw new PlatformError('UNKNOWN_PLAYER', `There is no seat "${stranger}" for an agent.`);
    }
  }

  /** The match with all its secrets. Do not send commands to it, or nobody learns of them. */
  get session(): GameSession<State, Command, Event, View, Options, PlayerEvent> {
    return this.#session;
  }

  get state(): 'new' | 'running' | 'stopped' {
    return this.#state;
  }

  /** Says whether a computer player plays this seat. */
  isAgent(playerId: PlayerId): boolean {
    return this.#agents.has(playerId);
  }

  /** When the time of the active players is over, in the time of the clock, or `null`. */
  get deadline(): number | null {
    return this.#timer?.deadline ?? null;
  }

  /** How many milliseconds the active players have left now, or `null` without a time limit. */
  get remainingMs(): number | null {
    const { deadline } = this;
    return deadline === null ? null : Math.max(0, deadline - this.#clock.now());
  }

  /** Says whether computer players and time limits stand still. */
  get isPaused(): boolean {
    return this.#isPaused;
  }

  /** Shows the first picture with `showFirst`, and starts the time limits and the computer players. Call it once. */
  start(showFirst: () => void): void {
    if (this.#state !== 'new') {
      throw new PlatformError('INVALID_STATE', 'A match can be started only once.');
    }
    this.#state = 'running';
    this.guard(() => {
      this.#timer = new MatchTimer(this.#session, this.#clock, (outcome) => {
        if (outcome.ok) this.showChange(outcome.events);
      });
      this.#updateTimer();
      showFirst();
      this.#options.onChange?.();
      this.#continue();
    });
  }

  /**
   * Sends a command as a player, and shows the change. Returns `null` when the match is not running,
   * or has just stopped with a bug.
   */
  submit(
    playerId: PlayerId,
    command: unknown,
    options: SubmitOptions = {},
  ): SubmitResult<Event> | null {
    const results: SubmitResult<Event>[] = [];
    this.guard(() => {
      const before = this.#session.revision;
      const result = this.#session.submit(playerId, command, options);
      results.push(result);
      // A command that arrives again gets its first answer, and changes nothing.
      if (result.ok && this.#session.revision !== before) this.showChange(result.events);
    });
    return this.#state === 'running' ? (results[0] ?? null) : null;
  }

  /**
   * Stops computer players and time limits, or lets them continue. A time limit then starts again
   * with the full time. People can play also during a pause.
   */
  setPaused(isPaused: boolean): void {
    if (isPaused === this.#isPaused) return;
    this.#isPaused = isPaused;
    this.guard(() => {
      this.#updateTimer();
      this.#options.onChange?.();
      if (!isPaused) this.#continue();
    });
  }

  /** Takes back the last commands and timeouts. The setup must allow it. */
  undo(steps: number, beforeShowing?: () => void): void {
    this.guard(() => {
      this.#session.undo(steps);
      beforeShowing?.();
      this.showChange([]);
    });
  }

  /** Shows a change of the match, and lets the match go on when it is shown. */
  showChange(events: readonly Event[]): void {
    this.#updateTimer();
    const shown = this.#options.show(events);
    this.#options.onChange?.();

    const { revision } = this.#session;
    const next = () => {
      // After a newer change, only that one continues.
      if (revision === this.#session.revision) this.#continue();
    };
    if (shown) this.after(shown, next);
    else next();
  }

  /**
   * Resolves when `reportShown` reports the revision, when a newer revision replaces it, or after
   * `shownTimeout`. Call it before the picture is sent, because the report can come at once.
   */
  waitUntilShown(revision: number): Promise<void> {
    // A newer picture ends an older animation.
    this.reportShown(Infinity);
    const shown = new Promise<void>((resolve) => {
      this.#waiting.push({ revision, resolve });
    });
    this.#schedule(() => {
      this.reportShown(revision);
    }, this.#options.shownTimeout ?? 10_000);
    return shown;
  }

  /** Ends the waits for this revision and the ones before it. */
  reportShown(revision: number): void {
    const done = this.#waiting.filter((waiting) => waiting.revision <= revision);
    this.#waiting = this.#waiting.filter((waiting) => waiting.revision > revision);
    for (const { resolve } of done) resolve();
  }

  /** Ends all work. */
  stop(): void {
    this.#state = 'stopped';
    this.#timer?.stop();
    for (const cleanup of this.#cleanups) cleanup();
    this.#cleanups.clear();
    this.reportShown(Infinity);
  }

  /** Runs a step of the match, and stops the match when the step has a bug. */
  guard(step: () => void): void {
    if (this.#state !== 'running') return;
    try {
      step();
    } catch (error) {
      this.#fail(error);
    }
  }

  /** Runs the callback when the promise resolves, as a step of the match. */
  after<Value>(promise: Promise<Value>, callback: (value: Value) => void): void {
    promise.then(
      (value) => {
        this.guard(() => {
          callback(value);
        });
      },
      (error: unknown) => {
        this.#fail(error);
      },
    );
  }

  #updateTimer(): void {
    if (this.#isPaused) this.#timer?.stop();
    else this.#timer?.update();
  }

  /** Lets a computer player act, and tells the host that the match has settled. */
  #continue(): void {
    const { activePlayers, revision } = this.#session;
    const agent = activePlayers.find((id) => this.#agents.has(id));
    if (agent !== undefined && !this.#isPaused) {
      this.#schedule(() => {
        if (revision === this.#session.revision) this.#askAgent(agent);
      }, this.#options.agentDelay ?? 600);
    }
    this.#options.onSettled?.();
  }

  #askAgent(playerId: PlayerId): void {
    if (this.#isPaused) return;
    const { revision } = this.#session;
    const random =
      this.#randoms.get(playerId) ??
      createRandom(
        // A continued match must not repeat the choices from its start.
        JSON.stringify(['player', this.#session.seed, playerId, this.#startRevision]),
      );
    this.#randoms.set(playerId, random);
    const agent = this.#agents.get(playerId);
    if (!agent) return;
    const timeLimit = agent.timeLimit ?? this.#options.agentTimeLimit ?? DEFAULT_AGENT_TIME_LIMIT;
    const actions = this.#session.getAvailableActions(playerId);
    const view = this.#session.getPlayerView(playerId);
    const choice = Promise.resolve().then(() =>
      agent.chooseCommand({ playerId, view, actions, random, timeLimit }),
    );
    let cancelTimer = (): void => undefined;
    const timedOut = new Promise<typeof TIMED_OUT>((resolve) => {
      cancelTimer = this.#schedule(() => {
        resolve(TIMED_OUT);
      }, timeLimit);
    });
    // An agent that blocks the thread cannot be stopped, so its late answer still counts. Agents in a
    // worker can always be stopped.
    void choice.then(cancelTimer, cancelTimer);
    this.after(Promise.race([choice, timedOut]), (outcome) => {
      // Somebody else has acted in between, so the agent is asked again with the new view.
      if (revision !== this.#session.revision || this.#isPaused) {
        if (outcome === TIMED_OUT) agent.cancel?.(playerId);
        return;
      }
      let command: Command = outcome as Command;
      if (outcome === TIMED_OUT) {
        agent.cancel?.(playerId);
        if (actions.length === 0) {
          throw new PlatformError(
            'AGENT_TOO_SLOW',
            `The agent of "${playerId}" did not choose a command within ${String(timeLimit)} ms, and the game lists no commands to choose one at random.`,
          );
        }
        command = random.pick(actions);
        this.#options.onNotice?.(
          `The computer player "${playerId}" took longer than ${formatSeconds(timeLimit)}, so it played a random move.`,
        );
      }
      const result = this.#session.submit(playerId, command);
      if (!result.ok) {
        throw new PlatformError(
          'COMMAND_REFUSED',
          `The agent of "${playerId}" chose ${JSON.stringify(command)}, which the game refuses: ${result.error.message}`,
        );
      }
      this.showChange(result.events);
    });
  }

  /** Returns a function that cancels the callback. */
  #schedule(callback: () => void, milliseconds: number): () => void {
    const cancel = this.#clock.schedule(() => {
      this.#cleanups.delete(cancel);
      callback();
    }, milliseconds);
    this.#cleanups.add(cancel);
    return () => {
      cancel();
      this.#cleanups.delete(cancel);
    };
  }

  #fail(error: unknown): void {
    if (this.#state === 'stopped') return;
    this.stop();
    this.#options.onError(error);
  }
}

function formatSeconds(milliseconds: number): string {
  const seconds = milliseconds / 1000;
  return `${String(Number.isInteger(seconds) ? seconds : seconds.toFixed(1))} s`;
}
