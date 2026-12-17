import {
  createRandom,
  PlatformError,
  z,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type PlayerId,
} from '@boardgame-studio/game-sdk';
import { applyCommand, Lock, type CommandError } from './apply-command.js';
import { copy, seal } from './data.js';
import type { HistoryEntry } from './history.js';
import { callGame, createPosition, type Position } from './position.js';

export interface MatchSetup {
  /** The players in seat order. */
  readonly players: readonly PlayerId[];
  /** The same seed and commands always give the same match. */
  readonly seed: string;
  /** Checked with the game's `optionsSchema`. */
  readonly options?: unknown;
}

export type MatchStatus = 'active' | 'finished';

export interface SubmitOptions {
  /**
   * Identifies the command, so that it is safe to send it again after a lost answer. A repeated ID
   * from the same player returns the first outcome, and the command does not run again.
   */
  readonly commandId?: string;
  /** Refuses the command when the match has moved on since this revision. */
  readonly expectedRevision?: number;
}

/** The outcome of a command. A refused command changes nothing. */
export type SubmitResult<Event> =
  | {
      readonly ok: true;
      /** The revision that the command created. */
      readonly revision: number;
      /** All events with all secrets. Filter them with `getPlayerEvents` for each player. */
      readonly events: readonly Event[];
    }
  | { readonly ok: false; readonly error: CommandError };

/** Starts a match. Throws a `PlatformError` when the players or the options do not fit the game. */
export function createSession<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  setup: MatchSetup,
): GameSession<State, Command, Event, View, Options, PlayerEvent> {
  const { options: givenOptions = {} } = setup;
  const players = checkPlayers(game, setup.players);
  const options = checkOptions(game, givenOptions);
  const random = createRandom(setup.seed);
  const state = callGame(game.id, 'setup', () => game.setup({ players, options, random }));
  return new GameSession(game, players, createPosition(game, players, state, random.getState()));
}

/**
 * One running match.
 *
 * It holds the complete state, so it belongs on the trusted side. Send a player only what
 * `getPlayerView` and `getPlayerEvents` return.
 */
export class GameSession<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly #game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>;
  readonly #lock = new Lock();
  readonly #history: HistoryEntry<Command, Event>[] = [];
  /** The outcomes of commands with an ID. */
  readonly #outcomes = new Map<string, SubmitResult<Event>>();
  #position: Position<State>;

  /** The players in seat order. */
  readonly players: readonly PlayerId[];

  /** Use `createSession`. */
  constructor(
    game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
    players: readonly PlayerId[],
    position: Position<State>,
  ) {
    this.#game = game;
    this.players = players;
    this.#position = position;
  }

  /** The number of the current state. It starts at 0 and grows by 1 with each accepted command. */
  get revision(): number {
    return this.#history.length;
  }

  /** Every change so far, from the first to the last. It contains all secrets. */
  get history(): readonly HistoryEntry<Command, Event>[] {
    return [...this.#history];
  }

  get status(): MatchStatus {
    return this.#position.result === null ? 'active' : 'finished';
  }

  /** The result of a finished match, or `null`. */
  get result(): GameResult | null {
    return this.#position.result;
  }

  /** The players who may act now. The list is empty when the match is over. */
  get activePlayers(): readonly PlayerId[] {
    return this.#position.activePlayers;
  }

  /** The complete state with all secrets. It cannot be changed. */
  get state(): State {
    return this.#position.state;
  }

  /**
   * Sends a player's command to the game.
   *
   * `playerId` must come from a trusted source, such as the login, and never from the command. It
   * throws only when the player is unknown or when the game itself has a bug. The match does not
   * change in that case.
   */
  submit(
    playerId: PlayerId,
    command: unknown,
    { commandId, expectedRevision }: SubmitOptions = {},
  ): SubmitResult<Event> {
    this.#requirePlayer(playerId);
    return this.#lock.run(() => {
      if (commandId === undefined) return this.#apply(playerId, command, {}, expectedRevision);

      // The key includes the player, so that nobody can read the outcome of someone else's command.
      const key = JSON.stringify([playerId, commandId]);
      const known = this.#outcomes.get(key);
      if (known) return known;
      const outcome = this.#apply(playerId, command, { commandId }, expectedRevision);
      this.#outcomes.set(key, outcome);
      return outcome;
    });
  }

  #apply(
    playerId: PlayerId,
    input: unknown,
    id: { readonly commandId?: string },
    expectedRevision = this.revision,
  ): SubmitResult<Event> {
    if (expectedRevision !== this.revision) {
      return {
        ok: false,
        error: {
          source: 'engine',
          code: 'STALE_REVISION',
          message: `The match is at revision ${this.revision}, not ${expectedRevision}.`,
          details: { revision: this.revision },
        },
      };
    }
    const applied = applyCommand(this.#game, this.players, this.#position, playerId, input);
    if (!applied.ok) return applied;

    const { command, events } = applied;
    const revision = this.revision + 1;
    this.#position = applied.position;
    this.#history.push(
      Object.freeze({ kind: 'command', revision, playerId, ...id, command, events }),
    );
    return { ok: true, revision, events };
  }

  getPlayerView(playerId: PlayerId): View {
    this.#requirePlayer(playerId);
    return callGame(this.#game.id, 'getPlayerView', () =>
      this.#game.getPlayerView(this.state, playerId),
    );
  }

  /** Returns what the player may know about the events. Events that they must not see are left out. */
  getPlayerEvents(events: readonly Event[], playerId: PlayerId): PlayerEvent[] {
    this.#requirePlayer(playerId);
    return callGame(this.#game.id, 'getPlayerEvent', () =>
      events
        .map((event) => this.#game.getPlayerEvent(event, playerId))
        .filter((event) => event !== null),
    );
  }

  /**
   * Lists the commands that the player can send now.
   *
   * The list is empty for a player who is not active, and for a game that does not list commands.
   */
  getAvailableActions(playerId: PlayerId): readonly Command[] {
    const view = this.getPlayerView(playerId);
    if (!this.activePlayers.includes(playerId)) return [];
    return callGame(
      this.#game.id,
      'getAvailableActions',
      () => this.#game.getAvailableActions?.(view, playerId) ?? [],
    );
  }

  #requirePlayer(playerId: PlayerId): void {
    if (!this.players.includes(playerId)) {
      throw new PlatformError('UNKNOWN_PLAYER', `"${playerId}" does not take part in this match.`);
    }
  }
}

function checkPlayers(
  game: { readonly id: string; readonly players: { readonly min: number; readonly max: number } },
  players: readonly PlayerId[],
): readonly PlayerId[] {
  const { min, max } = game.players;
  if (players.length < min || players.length > max) {
    const range = min === max ? `${min}` : `${min} to ${max}`;
    throw new PlatformError(
      'INVALID_PLAYERS',
      `The game "${game.id}" needs ${range} players, but got ${players.length}.`,
    );
  }
  if (new Set(players).size !== players.length) {
    throw new PlatformError('INVALID_PLAYERS', 'Every player needs a different ID.');
  }
  return seal([...players], 'players');
}

function checkOptions<Options>(
  game: { readonly id: string; readonly optionsSchema: z.ZodType<Options> },
  options: unknown,
): Options {
  const result = game.optionsSchema.safeParse(options);
  if (!result.success) {
    throw new PlatformError(
      'INVALID_OPTIONS',
      `The options do not fit the game "${game.id}":\n${z.prettifyError(result.error)}`,
    );
  }
  return seal(copy(result.data), 'options');
}
