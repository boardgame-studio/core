import {
  PlatformError,
  SPECTATOR_ID,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type Bot,
  type PieceColor,
  type PlayerId,
} from '@boardgame-studio/sdk';
import type {
  HostMessage,
  RendererMessage,
  RendererUpdate,
} from '@boardgame-studio/renderer-protocol';
import {
  getViewers,
  type Clock,
  type CommandError,
  type GameSession,
  type MatchSetup,
  type SubmitResult,
} from '@boardgame-studio/core-engine';
import { MatchLoop } from './match-loop.js';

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
  /** The color of each player's pieces, from `assignColors`. */
  readonly colors?: Readonly<Record<PlayerId, PieceColor>>;
  /** The seats of computer players. People play all other seats on this device. */
  readonly bots?: Readonly<Record<PlayerId, Bot<View, Command>>>;
  /** How long a computer player waits before a move, so that people can follow. The default is 600. */
  readonly botDelay?: number;
  /** How long a computer player may think about one move. See `MatchLoopOptions`. */
  readonly botTimeLimit?: number;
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
  /** Receives what the developer should know, such as a computer player that was too slow. */
  readonly onNotice?: (message: string) => void;
  /** Receives a bug in the game or a bot. The runtime has stopped then. */
  readonly onError: (error: unknown) => void;
}

/**
 * Plays a match on one device, as the host of its clients (docs/decisions/clients.md).
 *
 * The match loop asks computer players and keeps the time limits. This class adds what belongs to
 * one shared device: whose picture is on the screen, the cover between two people, and the messages
 * of the one renderer. Everybody who shares the device is trusted, because the complete state is in
 * its memory.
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
  readonly #loop: MatchLoop<State, Command, Event, View, Options, PlayerEvent>;
  #viewer: PlayerId;
  #fixedViewer: PlayerId | null = null;
  #nextViewer: PlayerId | null = null;

  /** Creates the match. Throws a `PlatformError` when the setup or the bots do not fit. */
  constructor(options: LocalRuntimeOptions<State, Command, Event, View, Options, PlayerEvent>) {
    this.#options = options;
    const { game, setup, bots, botDelay, botTimeLimit, shownTimeout, clock } = options;
    const { onChange, onNotice, onError } = options;
    this.#loop = new MatchLoop({
      game,
      setup,
      ...(bots && { bots }),
      ...(botDelay !== undefined && { botDelay }),
      ...(botTimeLimit !== undefined && { botTimeLimit }),
      ...(shownTimeout !== undefined && { shownTimeout }),
      ...(clock && { clock }),
      // Behind the cover, the renderer gets nothing until the person is ready.
      show: (events) => (this.#nextViewer === null ? this.#render(events) : null),
      onSettled: () => {
        this.#followTurns();
      },
      ...(onChange && { onChange }),
      ...(onNotice && { onNotice }),
      onError,
    });

    const { players, activePlayers } = this.#loop.session;
    const people = players.filter((id) => !this.#loop.isBot(id));
    // With only computer players, the picture of the first one is shown.
    this.#viewer = people.find((id) => activePlayers.includes(id)) ?? people[0] ?? players[0] ?? '';
    if (people.length > 1 && this.#hides) this.#nextViewer = this.#viewer;
  }

  /** The match with all its secrets. Do not send commands to it, or the renderer does not learn. */
  get session(): GameSession<State, Command, Event, View, Options, PlayerEvent> {
    return this.#loop.session;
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
    return this.#loop.deadline;
  }

  /** Sends the first update. Call it once. */
  start(): void {
    if (this.#loop.state !== 'new') {
      throw new PlatformError('INVALID_STATE', 'A local match can be started only once.');
    }
    this.#loop.start(() => {
      if (this.#nextViewer === null) void this.#render();
    });
  }

  /** Handles a message from the renderer of the player on the screen. */
  receive(message: RendererMessage<Command>): void {
    this.#loop.guard(() => {
      if (message.type === 'shown') {
        this.#loop.reportShown(message.revision);
        return;
      }
      // Behind the cover, nobody may play.
      if (this.#nextViewer !== null) return;
      const { commandId, command } = message;
      if (this.#viewer === SPECTATOR_ID) {
        const text = 'A spectator cannot play.';
        this.#refuse(commandId, command, { source: 'engine', code: 'NOT_ACTIVE', message: text });
        return;
      }
      const { revision } = this.#loop.session;
      // The engine answers a command that arrives again, also after the revision has changed.
      const result = this.#loop.submit(this.#viewer, command, {
        commandId,
        expectedRevision: message.revision,
      });
      if (result === null) return;
      if (!result.ok) {
        this.#refuse(commandId, command, result.error);
      } else if (this.#loop.session.revision === revision) {
        // The first answer was lost, so the player gets the newest picture again.
        void this.#render();
      }
    });
  }

  /** The person in `nextViewer` has the device now. */
  takeDevice(): void {
    const next = this.#nextViewer;
    if (next === null) return;
    this.#loop.guard(() => {
      this.#changeViewer(next);
    });
  }

  /**
   * Keeps the renderer of one player on the screen, also when it is not their turn. With `null`,
   * the screen follows the turns again. It is a tool for developers, because it shows what another
   * person may not see. `SPECTATOR_ID` shows what a spectator sees, when the game can have one.
   */
  setViewer(playerId: PlayerId | null): void {
    const { players, activePlayers } = this.#loop.session;
    if (playerId !== null && !getViewers(this.#options.game, players).includes(playerId)) {
      throw new PlatformError('UNKNOWN_PLAYER', `"${playerId}" does not take part in this match.`);
    }
    this.#fixedViewer = playerId;
    const waiting = activePlayers.filter((id) => !this.#loop.isBot(id));
    const next = playerId ?? (waiting.includes(this.#viewer) ? this.#viewer : waiting[0]);
    if (next === undefined || (next === this.#viewer && this.#nextViewer === null)) return;
    if (this.#loop.state === 'new') {
      this.#viewer = next;
      this.#nextViewer = null;
    }
    this.#loop.guard(() => {
      this.#changeViewer(next);
    });
  }

  /**
   * Sends a command as any player, also in the seat of a computer player. It is a tool for
   * developers. Returns `null` when the match is not running, or has just stopped with a bug.
   */
  submit(playerId: PlayerId, command: unknown): SubmitResult<Event> | null {
    return this.#loop.submit(playerId, command);
  }

  /** Says whether computer players and time limits stand still. */
  get isPaused(): boolean {
    return this.#loop.isPaused;
  }

  /**
   * Stops computer players and time limits, or lets them continue. A time limit then starts again
   * with the full time. People can play also during a pause.
   */
  setPaused(isPaused: boolean): void {
    this.#loop.setPaused(isPaused);
  }

  /** Takes back the last commands and timeouts. The setup must allow it. */
  undo(steps = 1): void {
    this.#loop.undo(steps, () => {
      this.#nextViewer = null;
    });
  }

  /**
   * What one player may know now, as an update of the renderer protocol (docs/decisions/clients.md). `events` are the
   * events of the last change, and the player receives only their own version of them.
   */
  createUpdate(
    playerId: PlayerId,
    events: readonly Event[] = [],
  ): RendererUpdate<View, Command, PlayerEvent> {
    const { session } = this.#loop;
    return session.getPlayerUpdate(playerId, events, {
      names: Object.fromEntries(session.players.map((id) => [id, this.#getName(id)])),
      ...(this.#options.colors && { colors: this.#options.colors }),
      canAct: !this.#loop.isBot(playerId),
      remainingMs: this.#loop.remainingMs,
    });
  }

  /** Ends all work. The renderer keeps its last picture until the host stops it. */
  stop(): void {
    this.#loop.stop();
  }

  get #hides(): boolean {
    return this.#options.hidesBetweenPlayers ?? true;
  }

  #getName(playerId: PlayerId): string {
    return this.#options.names?.[playerId] ?? playerId;
  }

  #refuse(commandId: string, command: Command, refusal: CommandError): void {
    this.#options.send({ type: 'refused', commandId, command, refusal });
    this.#options.onRefused?.(refusal);
  }

  /** Gives the device to the next person whose turn it is, unless a developer fixed the viewer. */
  #followTurns(): void {
    if (this.#fixedViewer !== null) return;
    const current = this.#nextViewer ?? this.#viewer;
    const waiting = this.#loop.session.activePlayers.filter((id) => !this.#loop.isBot(id));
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

  /**
   * Sends the update of the player on the screen. The promise resolves when the renderer has shown
   * it, when a newer update replaces it, or after `shownTimeout`.
   */
  #render(events: readonly Event[] = []): Promise<void> {
    const update = this.createUpdate(this.#viewer, events);
    const shown = this.#loop.waitUntilShown(update.revision);
    this.#options.send(update);
    return shown;
  }
}
