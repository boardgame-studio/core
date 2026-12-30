import type { z } from 'zod';
import { PlatformError } from './errors.js';
import type { PlayerId } from './player.js';
import type { Random } from './random.js';
import type { GameGuide } from './lesson.js';
import type { GameResult } from './result.js';
import type { GameTimer } from './timer.js';
import type { TransitionResult } from './transition.js';

/** A player's decision, named in the imperative: `PLAY_CARD`. */
export interface GameCommand {
  readonly type: string;
  /** Not allowed. The acting player is always `CommandContext.playerId`. */
  readonly playerId?: never;
}

/**
 * Something that happened in the game, named in the past tense: `CARD_PLAYED`.
 *
 * An event describes the game only. It contains no positions, animations, or other drawing details.
 */
export interface GameEvent {
  readonly type: string;
}

export interface SetupContext<Options> {
  /** The players in seat order. */
  readonly players: readonly PlayerId[];
  readonly options: Options;
  readonly random: Random;
}

export interface CommandContext {
  /** The player who sent the command, as established by the runtime. */
  readonly playerId: PlayerId;
  readonly random: Random;
}

/**
 * What someone without a seat sees. It must be only what every player knows: whatever is hidden from
 * one of them is hidden here too. `checkGame` checks that against the secrets of the game.
 */
export interface SpectatorRules<State, Event, View, SpectatorEvent> {
  /** The view of the table, in the shape of a player's view, without anything of one player. */
  getView(state: State): View;
  /** The event as every player may know it, or `null` when one of them must not learn of it. */
  getEvent(event: Event): SpectatorEvent | null;
}

/**
 * The rules of one game.
 *
 * Every function must be pure and deterministic. State, commands, events, views, and options must
 * be plain JSON data, which `isJsonValue` can check.
 */
export interface GameDefinition<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent = Event,
> {
  /** A stable name in lowercase words with hyphens, such as `tic-tac-toe`. */
  readonly id: string;
  /** Increase it when the same seed and commands could produce a different match. */
  readonly version: number;
  readonly players: { readonly min: number; readonly max: number };
  /** Checks the options of a new match. Use `noOptions` for a game without options. */
  readonly optionsSchema: z.ZodType<Options>;
  /**
   * Checks the shape of a command before `transition` receives it.
   *
   * It must not transform values, because the engine stores the checked command in the history.
   */
  readonly commandSchema: z.ZodType<Command>;

  /** Creates the state at the start of a match. */
  setup(context: SetupContext<Options>): State;

  /**
   * Returns the players who may act now: one in a game with turns, or several who choose at the same
   * time. Every player may see this list. It is empty when the match is over.
   */
  getActivePlayers(state: State): readonly PlayerId[];

  /**
   * Applies one command. It returns a new state and leaves the given state unchanged.
   *
   * The engine calls it only for an active player and a command that matches `commandSchema`.
   */
  transition(
    state: State,
    command: Command,
    context: CommandContext,
  ): TransitionResult<State, Event>;

  /** Returns everything that the player may know about the state, and nothing more. */
  getPlayerView(state: State, playerId: PlayerId): View;

  /**
   * Returns what the player may know about an event: the event itself, a version with less detail,
   * or `null` when the player must not learn that it happened.
   */
  getPlayerEvent(event: Event, playerId: PlayerId): PlayerEvent | null;

  /**
   * Lets people watch a match without a seat. A game without it has no spectators.
   *
   * When a view depends on the player only to show their own secrets, `getPlayerView` with
   * `SPECTATOR_ID` may be enough. It is not when the view looks up the seat of the player.
   */
  readonly spectators?:
    SpectatorRules<NoInfer<State>, NoInfer<Event>, NoInfer<View>, NoInfer<PlayerEvent>> | undefined;

  /**
   * Lists the commands that the player can send now.
   *
   * It receives the player's view instead of the state, so it cannot reveal hidden information.
   */
  getAvailableActions?(view: NoInfer<View>, playerId: PlayerId): readonly NoInfer<Command>[];

  /**
   * Lets players take back their own last command, one after the other. Without it, nobody can.
   *
   * Say yes only to a command that told the player nothing new, because they keep what they saw: no
   * card was drawn, and nothing hidden was shown. Say no to the end of a turn, so that the player
   * decides there that the turn is right.
   *
   * The engine goes back when a player sends `TAKE_BACK`, and it lists that command in the `actions` of
   * an update when it is possible. Another player's command, a timeout and the end of the match all
   * stop it.
   */
  canTakeBack?(move: Move<NoInfer<Command>, NoInfer<Event>>): boolean;

  /** Limits the time of the players. Leave it out for a game without time limits. */
  readonly timer?: GameTimer<NoInfer<State>, NoInfer<Event>>;

  /** Only in a game from `teachGame`, which adds a tutorial to the rules. */
  readonly guide?: GameGuide<NoInfer<State>, NoInfer<Command>>;

  /** Returns the result when the match is over, and `null` while it continues. */
  getGameResult(state: State): GameResult | null;
}

/** A command that a player sent, and what followed from it. The events have all secrets. */
export interface Move<Command extends GameCommand, Event extends GameEvent> {
  readonly playerId: PlayerId;
  readonly command: Command;
  readonly events: readonly Event[];
}

/**
 * Takes back the last command of the player who sends it, when `canTakeBack` of the game allows it. The
 * engine answers it, so `commandSchema` and `transition` never see it.
 */
export const TAKE_BACK = Object.freeze({ type: 'TAKE_BACK' } as const);
export type TakeBack = typeof TAKE_BACK;

/** The form of a game ID: lowercase words with hyphens, such as `tic-tac-toe`. */
export const GAME_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/**
 * Defines a game and infers its types from the given functions.
 *
 * Annotate the return type of each function. Without it, TypeScript widens a value such as `'X'` to
 * `string`.
 *
 * It throws a `PlatformError` when the ID, the version, or the player range is not valid.
 */
export function defineGame<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  definition: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
): GameDefinition<State, Command, Event, View, Options, PlayerEvent> {
  const { id, version, players } = definition;
  const problem =
    (!GAME_ID.test(id) && 'the ID must be lowercase words with hyphens, such as "tic-tac-toe"') ||
    (!(Number.isSafeInteger(version) && version >= 1) && 'the version must be an integer from 1') ||
    (!(Number.isSafeInteger(players.min) && players.min >= 1) &&
      'the minimum number of players must be an integer from 1') ||
    (!(Number.isSafeInteger(players.max) && players.max >= players.min) &&
      'the maximum number of players must be an integer that is not below the minimum');
  if (problem) {
    throw new PlatformError(
      'INVALID_GAME_DEFINITION',
      `The game "${id}" is not valid: ${problem}.`,
    );
  }
  return definition;
}
