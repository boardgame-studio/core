import {
  PlatformError,
  SPECTATOR_ID,
  TAKE_BACK,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type PlayerId,
  type TimeLimit,
} from '@boardgame-studio/sdk';
import { applyCommand, applyTimeout, Lock, refuse, type CommandError } from './apply-command.js';
import { seal } from './data.js';
import { getEntryEvents, getValidRevisions, type HistoryEntry } from './history.js';
import { callGame, createPosition, type Position } from './position.js';
import {
  eventsOf,
  getPlayerUpdate,
  listActions,
  viewOf,
  type PlayerUpdate,
  type PlayerUpdateOptions,
} from './player-update.js';
import { compareEnd, runHistory } from './replay.js';
import {
  createSavedMatch,
  parseSavedMatch,
  type MatchInfo,
  type SavedMatch,
} from './saved-match.js';
import { checkOptions, checkPlayers, startMatch, type MatchSetup } from './start-match.js';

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
  const { info, position } = startMatch(game, setup);
  return new GameSession(game, info, position, []);
}

/**
 * Continues a match that `GameSession.save` returned earlier.
 *
 * Throws a `PlatformError` when the data is not valid, or when it belongs to another game or to
 * another version of the game's rules.
 */
export function restoreSession<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  savedMatch: unknown,
): GameSession<State, Command, Event, View, Options, PlayerEvent> {
  const saved = parseSavedMatch(game, savedMatch);
  if (saved.game.version !== game.version) {
    throw new PlatformError(
      'INCOMPATIBLE_GAME_VERSION',
      `This match needs version ${saved.game.version} of the game "${game.id}", but this is version ${game.version}.`,
    );
  }
  const players = checkPlayers(game, saved.players);
  const options = checkOptions(game, saved.options);
  const { seed, allowUndo } = saved;
  return new GameSession(
    game,
    {
      players,
      seed,
      options,
      allowUndo,
      ...(saved.game.commit === undefined ? {} : { gameCommit: saved.game.commit }),
    },
    createPosition(game, players, saved.state as State, saved.random),
    seal(saved.history, 'history') as readonly HistoryEntry<Command, Event>[],
  );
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
  readonly #info: MatchInfo;
  readonly #history: HistoryEntry<Command, Event>[];
  /** The outcomes of commands with an ID. */
  readonly #outcomes = new Map<string, SubmitResult<Event>>();
  #position: Position<State>;

  /** Use `createSession` or `restoreSession`. */
  constructor(
    game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
    info: MatchInfo,
    position: Position<State>,
    history: readonly HistoryEntry<Command, Event>[],
  ) {
    this.#game = game;
    this.#info = info;
    this.#position = position;
    this.#history = [...history];
    for (const entry of history) {
      if (entry.kind === 'timeout') continue;
      const { playerId, commandId, revision } = entry;
      if (playerId === undefined || commandId === undefined) continue;
      const events = getEntryEvents(entry);
      this.#outcomes.set(outcomeKey(playerId, commandId), { ok: true, revision, events });
    }
  }

  /** The players in seat order. */
  get players(): readonly PlayerId[] {
    return this.#info.players;
  }

  /** Whoever knows the seed can calculate everything random in the match, so it is a secret. */
  get seed(): string {
    return this.#info.seed;
  }

  /** The number of the current state. It starts at 0 and grows by 1 with each accepted command. */
  get revision(): number {
    return this.#history.length;
  }

  /** Every change so far, from the first to the last. It contains all secrets. */
  get history(): readonly HistoryEntry<Command, Event>[] {
    return [...this.#history];
  }

  /** How many commands and timeouts `undo` can take back now. It is 0 when the match does not allow undo. */
  get undoableSteps(): number {
    return this.#info.allowUndo ? getValidRevisions(this.#history).length - 1 : 0;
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

  /** The time limit that applies now, or `null`. `MatchTimer` watches it. */
  get timeLimit(): TimeLimit | null {
    return this.#position.timeLimit;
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

      const key = outcomeKey(playerId, commandId);
      const known = this.#outcomes.get(key);
      if (known) return known;
      const outcome = this.#apply(playerId, command, { commandId }, expectedRevision);
      this.#outcomes.set(key, outcome);
      return outcome;
    });
  }

  /**
   * Reports that the time limit with the given ID is over.
   *
   * Only the runtime may call it, never a player. It is refused when another limit applies by now,
   * for example because a command arrived just in time.
   */
  submitTimeout(limitId: string): SubmitResult<Event> {
    return this.#lock.run(() => {
      const applied = applyTimeout(this.#game, this.players, this.#position, limitId);
      if (!applied.ok) return applied;
      const { events } = applied;
      const revision = this.revision + 1;
      this.#position = applied.position;
      this.#history.push(Object.freeze({ kind: 'timeout', revision, limitId, events }));
      return { ok: true, revision, events };
    });
  }

  /**
   * Takes back the last commands and timeouts, also after the end of the match. Returns the new revision.
   *
   * An undo creates a new revision, so a revision number never stands for two different states. Use
   * it only when all players trust each other, because they remember what they saw.
   */
  undo(steps = 1): number {
    return this.#lock.run(() => {
      if (!this.#info.allowUndo) {
        throw new PlatformError('UNDO_NOT_ALLOWED', 'This match does not allow undo.');
      }
      const available = this.undoableSteps;
      if (!Number.isSafeInteger(steps) || steps < 1 || steps > available) {
        throw new PlatformError(
          'INVALID_ARGUMENT',
          `Cannot undo ${steps} commands, because ${available} can be undone.`,
        );
      }
      return this.#goBack(getValidRevisions(this.#history).at(-1 - steps) ?? 0);
    });
  }

  /** Makes an earlier revision valid again, and returns the new one. */
  #goBack(to: number, by: { readonly playerId?: PlayerId; readonly commandId?: string } = {}) {
    this.#position = this.#calculatePosition(to);
    const revision = this.revision + 1;
    this.#history.push(Object.freeze({ kind: 'undo', revision, to, ...by }));
    return revision;
  }

  /**
   * Whether the player can send `TAKE_BACK` now: the last command that counts is their own, the match
   * goes on, and the game says with `canTakeBack` that this command gave them no new information.
   */
  canTakeBack(playerId: PlayerId): boolean {
    if (!this.#game.canTakeBack || this.result !== null) return false;
    const last = this.#history[(getValidRevisions(this.#history).at(-1) ?? 0) - 1];
    if (last?.kind !== 'command' || last.playerId !== playerId) return false;
    const { command, events } = last;
    const move = { command, events, playerId };
    return callGame(this.#game.id, 'canTakeBack', () => this.#game.canTakeBack?.(move) ?? false);
  }

  /** Plays the match again, checks that it is still the same, and returns an earlier position. */
  #calculatePosition(target: number): Position<State> {
    const { position: start } = startMatch(this.#game, this.#info);
    const replay = runHistory(this.#game, this.players, start, this.#history);
    const { revision } = this;
    const end = replay.positions[revision];
    const difference =
      replay.difference ?? (end ? compareEnd({ revision, ...this.#position }, end) : null);
    const position = replay.positions[target];
    if (difference || !position) {
      throw new PlatformError(
        'NOT_DETERMINISTIC',
        `The game "${this.#game.id}" gave a different match for the same commands, so undo is not possible. The first difference is at revision ${difference?.revision ?? target}, in "${difference?.path ?? 'state'}".`,
      );
    }
    return position;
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
    if (this.#game.canTakeBack && isTakeBack(input)) {
      if (!this.canTakeBack(playerId)) {
        return refuse('NOTHING_TO_TAKE_BACK', 'You cannot take back your last move.');
      }
      const to = getValidRevisions(this.#history).at(-2) ?? 0;
      return { ok: true, revision: this.#goBack(to, { playerId, ...id }), events: [] };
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

  /** `SPECTATOR_ID` gives the view of a spectator, here and in the next functions. */
  getPlayerView(playerId: PlayerId): View {
    this.#requireViewer(playerId);
    return viewOf(this.#game, this.state, playerId);
  }

  /** Returns what the player may know about the events. Events that they must not see are left out. */
  getPlayerEvents(events: readonly Event[], playerId: PlayerId): PlayerEvent[] {
    this.#requireViewer(playerId);
    return eventsOf(this.#game, events, playerId);
  }

  /**
   * Lists the commands that the player can send now.
   *
   * The list is empty for a player who is not active, and for a game that does not list commands. It
   * never has `TAKE_BACK`, so that a bot does not go back and forth.
   */
  getAvailableActions(playerId: PlayerId): readonly Command[] {
    const view = this.getPlayerView(playerId);
    if (!this.activePlayers.includes(playerId)) return [];
    return listActions(this.#game, this.state, view, playerId);
  }

  /**
   * What one player may know now, in the shape of an update of the renderer protocol. `events` are
   * the events of the last change, with all secrets; the player receives only their version of them.
   */
  getPlayerUpdate(
    playerId: PlayerId,
    events: readonly Event[] = [],
    options?: PlayerUpdateOptions,
  ): PlayerUpdate<View, Command, PlayerEvent> {
    this.#requireViewer(playerId);
    const { revision, state, activePlayers, result } = this;
    const last = this.#history.at(-1);
    const commandId =
      last && last.kind !== 'timeout' && last.playerId === playerId
        ? (last.commandId ?? null)
        : null;
    const update = getPlayerUpdate(
      this.#game,
      { revision, state, activePlayers, result, events },
      playerId,
      { commandId, ...options },
    );
    if (options?.canAct === false || !this.canTakeBack(playerId)) return update;
    // The session answers it, so the type of the game's commands does not have it.
    return { ...update, actions: [...update.actions, TAKE_BACK as GameCommand as Command] };
  }

  /** Returns the match as plain JSON data, with all secrets. See `restoreSession`. */
  save(): SavedMatch {
    return createSavedMatch(this.#game, this.#info, this.#position, this.history);
  }

  #requireViewer(playerId: PlayerId): void {
    if (playerId !== SPECTATOR_ID) this.#requirePlayer(playerId);
  }

  #requirePlayer(playerId: PlayerId): void {
    if (!this.players.includes(playerId)) {
      throw new PlatformError('UNKNOWN_PLAYER', `"${playerId}" does not take part in this match.`);
    }
  }
}

const isTakeBack = (input: unknown): boolean =>
  typeof input === 'object' && input !== null && 'type' in input && input.type === TAKE_BACK.type;

/** The key includes the player, so that nobody can read the outcome of someone else's command. */
function outcomeKey(playerId: PlayerId, commandId: string): string {
  return JSON.stringify([playerId, commandId]);
}
