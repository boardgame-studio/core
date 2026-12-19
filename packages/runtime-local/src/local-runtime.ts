import {
  createRandom,
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerAgent,
  type PlayerId,
  type SeededRandom,
} from '@boardgame-studio/game-sdk';
import type {
  HostMessage,
  RendererMessage,
  RendererUpdate,
} from '@boardgame-studio/renderer-protocol';
import {
  createSession,
  MatchTimer,
  type Clock,
  type CommandError,
  GameSession,
  type MatchSetup,
  type SubmitResult,
} from '@boardgame-studio/state-engine';
import { systemClock } from './clock.js';

export interface LocalRuntimeOptions<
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
  /**
   * Carries messages to the renderer of the player on the screen. Messages of the renderer come
   * back through `receive`.
   */
  readonly send: (message: HostMessage<View, Command, PlayerEvent>) => void;
  /** The default name of a player is their ID. */
  readonly names?: Readonly<Record<PlayerId, string>>;
  /** The seats of computer players. People play all other seats on this device. */
  readonly agents?: Readonly<Record<PlayerId, PlayerAgent<View, Command>>>;
  /** How long a computer player waits before a move, so that people can follow. The default is 600. */
  readonly agentDelay?: number;
  /**
   * How long computer players wait for a renderer that does not report `shown`, in milliseconds.
   * The default is 10 000.
   */
  readonly shownTimeout?: number;
  /**
   * Covers the screen before another person looks at it. The default is `true`. Turn it off for a
   * game without hidden information. The host covers the screen while `nextViewer` is set.
   */
  readonly hidesBetweenPlayers?: boolean;
  readonly clock?: Clock;
  /** Called after every change of the match, and when another person gets the device. */
  readonly onChange?: () => void;
  /** Called when the rules refuse a command that a person has chosen. */
  readonly onRefused?: (error: CommandError) => void;
  /** Receives a bug in the game or an agent. The runtime has stopped then. */
  readonly onError: (error: unknown) => void;
}

/** A revision that the renderer has not reported as shown yet. */
interface Waiting {
  readonly revision: number;
  readonly resolve: () => void;
}

/**
 * Plays a match on one device, as the host of ADR 8.
 *
 * It sends each update to the renderer of the player on the screen, and gives the commands of the
 * renderer to the session. Everybody who shares the device is trusted, because the complete state
 * is in its memory.
 */
export class LocalRuntime<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly #options: LocalRuntimeOptions<State, Command, Event, View, Options, PlayerEvent>;
  readonly #session: GameSession<State, Command, Event, View, Options, PlayerEvent>;
  readonly #agents: ReadonlyMap<PlayerId, PlayerAgent<View, Command>>;
  readonly #startRevision: number;
  readonly #randoms = new Map<PlayerId, SeededRandom>();
  readonly #clock: Clock;
  /** Removes everything that could still call the runtime. */
  readonly #cleanups = new Set<() => void>();
  #state: 'new' | 'running' | 'stopped' = 'new';
  #timer: MatchTimer<Event> | null = null;
  #isPaused = false;
  #viewer: PlayerId;
  #fixedViewer: PlayerId | null = null;
  #nextViewer: PlayerId | null = null;
  #waiting: Waiting[] = [];

  /** Creates the match. Throws a `PlatformError` when the setup or the agents do not fit. */
  constructor(options: LocalRuntimeOptions<State, Command, Event, View, Options, PlayerEvent>) {
    const { game, setup, agents = {}, clock = systemClock } = options;
    this.#options = options;
    this.#session = setup instanceof GameSession ? setup : createSession(game, setup);
    this.#startRevision = this.#session.revision;
    this.#agents = new Map(Object.entries(agents));
    this.#clock = {
      now: () => clock.now(),
      schedule: (callback, milliseconds) =>
        clock.schedule(() => {
          this.#guard(callback);
        }, milliseconds),
    };

    const { players, activePlayers } = this.#session;
    const stranger = [...this.#agents.keys()].find((id) => !players.includes(id));
    if (stranger !== undefined) {
      throw new PlatformError('UNKNOWN_PLAYER', `There is no seat "${stranger}" for an agent.`);
    }
    const people = players.filter((id) => !this.#agents.has(id));
    // With only computer players, the picture of the first one is shown.
    this.#viewer = people.find((id) => activePlayers.includes(id)) ?? people[0] ?? players[0] ?? '';
    if (people.length > 1 && this.#hides) this.#nextViewer = this.#viewer;
  }

  /** The match with all its secrets. Do not send commands to it, or the renderer does not learn. */
  get session(): GameSession<State, Command, Event, View, Options, PlayerEvent> {
    return this.#session;
  }

  /** The player whose renderer is on the screen. */
  get viewer(): PlayerId {
    return this.#viewer;
  }

  /**
   * The person who must take the device now, or `null`. The host covers the screen until then, and
   * calls `takeDevice` when that person is ready.
   */
  get nextViewer(): PlayerId | null {
    return this.#nextViewer;
  }

  /** When the time of the active players is over, in the time of the clock, or `null`. */
  get deadline(): number | null {
    return this.#timer?.deadline ?? null;
  }

  /** Sends the first update. Call it once. */
  start(): void {
    if (this.#state !== 'new') {
      throw new PlatformError('INVALID_STATE', 'A local match can be started only once.');
    }
    this.#state = 'running';
    this.#guard(() => {
      this.#timer = new MatchTimer(this.#session, this.#clock, (outcome) => {
        if (outcome.ok) this.#showChange(outcome.events);
      });
      this.#updateTimer();
      // Behind the cover, the renderer gets nothing until the person is ready.
      if (this.#nextViewer === null) void this.#render();
      this.#options.onChange?.();
      this.#continue();
    });
  }

  /** Handles a message from the renderer of the player on the screen. */
  receive(message: RendererMessage<Command>): void {
    this.#guard(() => {
      if (message.type === 'shown') {
        this.#reportShown(message.revision);
        return;
      }
      // Behind the cover, nobody may play.
      if (this.#nextViewer !== null) return;
      const { revision } = this.#session;
      const result =
        message.revision === revision
          ? this.#session.submit(this.#viewer, message.command)
          : ({
              ok: false,
              error: {
                source: 'engine',
                code: 'STALE_REVISION',
                message: `The command was for revision ${String(message.revision)}, and the match is at ${String(revision)}.`,
              },
            } as const);
      if (result.ok) {
        this.#showChange(result.events);
        return;
      }
      this.#options.send({ type: 'refused', command: message.command, refusal: result.error });
      this.#options.onRefused?.(result.error);
    });
  }

  /** The person in `nextViewer` has the device now. */
  takeDevice(): void {
    const next = this.#nextViewer;
    if (next === null) return;
    this.#guard(() => {
      this.#changeViewer(next);
    });
  }

  /**
   * Keeps the renderer of one player on the screen, also when it is not their turn. With `null`,
   * the screen follows the turns again. It is a tool for developers, because it shows what another
   * person may not see.
   */
  setViewer(playerId: PlayerId | null): void {
    const { players, activePlayers } = this.#session;
    if (playerId !== null && !players.includes(playerId)) {
      throw new PlatformError('UNKNOWN_PLAYER', `"${playerId}" does not take part in this match.`);
    }
    this.#fixedViewer = playerId;
    const waiting = activePlayers.filter((id) => !this.#agents.has(id));
    const next = playerId ?? (waiting.includes(this.#viewer) ? this.#viewer : waiting[0]);
    if (next === undefined || (next === this.#viewer && this.#nextViewer === null)) return;
    if (this.#state === 'new') {
      this.#viewer = next;
      this.#nextViewer = null;
    }
    this.#guard(() => {
      this.#changeViewer(next);
    });
  }

  /**
   * Sends a command as any player, also in the seat of a computer player. It is a tool for
   * developers. Returns `null` when the match is not running, or has just stopped with a bug.
   */
  submit(playerId: PlayerId, command: unknown): SubmitResult<Event> | null {
    const results: SubmitResult<Event>[] = [];
    this.#guard(() => {
      const result = this.#session.submit(playerId, command);
      results.push(result);
      if (result.ok) this.#showChange(result.events);
    });
    return this.#state === 'running' ? (results[0] ?? null) : null;
  }

  /** Says whether computer players and time limits stand still. */
  get isPaused(): boolean {
    return this.#isPaused;
  }

  /**
   * Stops computer players and time limits, or lets them continue. A time limit then starts again
   * with the full time. People can play also during a pause.
   */
  setPaused(isPaused: boolean): void {
    if (isPaused === this.#isPaused) return;
    this.#isPaused = isPaused;
    this.#guard(() => {
      this.#updateTimer();
      this.#options.onChange?.();
      if (!isPaused) this.#continue();
    });
  }

  /** Takes back the last commands and timeouts. The setup must allow it. */
  undo(steps = 1): void {
    this.#guard(() => {
      this.#session.undo(steps);
      this.#nextViewer = null;
      this.#showChange([]);
    });
  }

  /**
   * What one player may know now, as an update of the renderer protocol (ADR 8). `events` are the
   * events of the last change, and the player receives only their own version of them.
   */
  createUpdate(
    playerId: PlayerId,
    events: readonly Event[] = [],
  ): RendererUpdate<View, Command, PlayerEvent> {
    const session = this.#session;
    return {
      type: 'update',
      playerId,
      revision: session.revision,
      view: session.getPlayerView(playerId),
      actions: this.#agents.has(playerId) ? [] : session.getAvailableActions(playerId),
      events: session.getPlayerEvents(events, playerId),
      activePlayers: session.activePlayers,
      result: session.result,
      names: Object.fromEntries(session.players.map((id) => [id, this.#getName(id)])),
      deadline: this.deadline,
    };
  }

  /** Ends all work. The renderer keeps its last picture until the host stops it. */
  stop(): void {
    this.#state = 'stopped';
    this.#timer?.stop();
    for (const cleanup of this.#cleanups) cleanup();
    this.#cleanups.clear();
    this.#reportShown(Infinity);
  }

  get #hides(): boolean {
    return this.#options.hidesBetweenPlayers ?? true;
  }

  #getName(playerId: PlayerId): string {
    return this.#options.names?.[playerId] ?? playerId;
  }

  #updateTimer(): void {
    if (this.#isPaused) this.#timer?.stop();
    else this.#timer?.update();
  }

  #showChange(events: readonly Event[]): void {
    this.#updateTimer();
    const shown = this.#nextViewer === null ? this.#render(events) : null;
    this.#options.onChange?.();

    const { revision } = this.#session;
    const next = () => {
      // After a newer change, only that one continues.
      if (revision === this.#session.revision) this.#continue();
    };
    if (shown) this.#after(shown, next);
    else next();
  }

  /** Lets computer players act, and gives the device to the next person. */
  #continue(): void {
    const { activePlayers, revision } = this.#session;
    const agent = activePlayers.find((id) => this.#agents.has(id));
    if (agent !== undefined && !this.#isPaused) {
      this.#schedule(() => {
        if (revision === this.#session.revision) this.#askAgent(agent);
      }, this.#options.agentDelay ?? 600);
    }

    if (this.#fixedViewer !== null) return;
    const current = this.#nextViewer ?? this.#viewer;
    const waiting = activePlayers.filter((id) => !this.#agents.has(id));
    if (waiting.includes(current)) return;
    const [next] = waiting;
    if (next === undefined) return;
    if (this.#hides) {
      this.#nextViewer = next;
      this.#options.onChange?.();
    } else {
      this.#changeViewer(next);
    }
  }

  #changeViewer(playerId: PlayerId): void {
    this.#viewer = playerId;
    this.#nextViewer = null;
    void this.#render();
    this.#options.onChange?.();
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
    const choice = this.#agents.get(playerId)?.chooseCommand({
      playerId,
      view: this.#session.getPlayerView(playerId),
      actions: this.#session.getAvailableActions(playerId),
      random,
    });
    this.#after(Promise.resolve(choice), (command) => {
      // Somebody else has acted in between, so the agent is asked again with the new view.
      if (revision !== this.#session.revision || this.#isPaused) return;
      const result = this.#session.submit(playerId, command);
      if (!result.ok) {
        throw new PlatformError(
          'COMMAND_REFUSED',
          `The agent of "${playerId}" chose ${JSON.stringify(command)}, which the game refuses: ${result.error.message}`,
        );
      }
      this.#showChange(result.events);
    });
  }

  /**
   * Sends the update of the player on the screen. The promise resolves when the renderer has shown
   * it, when a newer update replaces it, or after `shownTimeout`.
   */
  #render(events: readonly Event[] = []): Promise<void> {
    const update = this.createUpdate(this.#viewer, events);
    // A newer picture ends an older animation.
    this.#reportShown(Infinity);
    const shown = new Promise<void>((resolve) => {
      this.#waiting.push({ revision: update.revision, resolve });
    });
    this.#schedule(() => {
      this.#reportShown(update.revision);
    }, this.#options.shownTimeout ?? 10_000);
    this.#options.send(update);
    return shown;
  }

  #reportShown(revision: number): void {
    const done = this.#waiting.filter((waiting) => waiting.revision <= revision);
    this.#waiting = this.#waiting.filter((waiting) => waiting.revision > revision);
    for (const { resolve } of done) resolve();
  }

  #after<Value>(promise: Promise<Value>, callback: (value: Value) => void): void {
    promise.then(
      (value) => {
        this.#guard(() => {
          callback(value);
        });
      },
      (error: unknown) => {
        this.#fail(error);
      },
    );
  }

  #schedule(callback: () => void, milliseconds: number): void {
    const cancel = this.#clock.schedule(() => {
      this.#cleanups.delete(cancel);
      callback();
    }, milliseconds);
    this.#cleanups.add(cancel);
  }

  /** Runs a step of the match, and stops the match when the step has a bug. */
  #guard(step: () => void): void {
    if (this.#state !== 'running') return;
    try {
      step();
    } catch (error) {
      this.#fail(error);
    }
  }

  #fail(error: unknown): void {
    if (this.#state === 'stopped') return;
    this.stop();
    this.#options.onError(error);
  }
}
