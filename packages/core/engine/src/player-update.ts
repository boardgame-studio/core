import {
  PlatformError,
  SPECTATOR_ID,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type Lesson,
  type PieceColor,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { callGame } from './position.js';

/**
 * What one player may know at one revision, or a spectator, whose `playerId` is `SPECTATOR_ID`. It has the shape of an update of the renderer protocol,
 * so a host sends it as it is, but the engine knows nothing of the protocol.
 */
export interface PlayerUpdate<View, Command, Event> {
  readonly type: 'update';
  readonly playerId: PlayerId;
  readonly revision: number;
  readonly view: View;
  /** The commands that the player can send now. It is empty when the player cannot act. */
  readonly actions: readonly Command[];
  /** What happened in the change that led here, as this player may know it. */
  readonly events: readonly Event[];
  readonly activePlayers: readonly PlayerId[];
  readonly result: GameResult | null;
  readonly names: Readonly<Record<PlayerId, string>>;
  /** The color of each player's pieces, when the game has colors. */
  readonly colors?: Readonly<Record<PlayerId, PieceColor>>;
  /** How many milliseconds the active players have left, measured when the host sends it, or `null`. */
  readonly remainingMs: number | null;
  /** The ID of this player's command that made this revision, or `null` when something else made it. */
  readonly commandId: string | null;
  /** What the player reads in a tutorial. It is missing in every other match. */
  readonly lesson?: Lesson;
}

/** The match at one revision, with all its secrets. */
export interface MatchMoment<State, Event> {
  readonly revision: number;
  readonly state: State;
  readonly activePlayers: readonly PlayerId[];
  readonly result: GameResult | null;
  /** All events of the change that led to this revision. Empty at the start, after an undo, or after a jump. */
  readonly events: readonly Event[];
}

export interface PlayerUpdateOptions {
  /** The default is no names. */
  readonly names?: Readonly<Record<PlayerId, string>>;
  /** From `assignColors`. An empty one counts as none. */
  readonly colors?: Readonly<Record<PlayerId, PieceColor>>;
  /**
   * Whether the player chooses commands on this screen. It is `false` for a computer player and in a
   * replay, and then `actions` is empty. The default is `true`.
   */
  readonly canAct?: boolean;
  /** The default is `null`. */
  readonly remainingMs?: number | null;
  /** The default is `null`. `GameSession.getPlayerUpdate` finds it in the history. */
  readonly commandId?: string | null;
}

/**
 * Builds what one player receives at one revision: their view, their commands, and their version of
 * the events. Every host uses it, so that the local runtime, a replay, the testkit and later a
 * server send the same thing. With `SPECTATOR_ID` it builds the update of a spectator, and throws a
 * `PlatformError` when the game has none.
 */
export function getPlayerUpdate<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  moment: MatchMoment<State, Event>,
  playerId: PlayerId,
  {
    names = {},
    colors = {},
    canAct = true,
    remainingMs = null,
    commandId = null,
  }: PlayerUpdateOptions = {},
): PlayerUpdate<View, Command, PlayerEvent> {
  const { revision, state, activePlayers, result, events } = moment;
  const view = viewOf(game, state, playerId);
  const actions =
    canAct && activePlayers.includes(playerId) ? listActions(game, state, view, playerId) : [];
  const lesson = callGame(game.id, 'getLesson', () => game.guide?.getLesson(state, playerId));
  const playerEvents = eventsOf(game, events, playerId);
  return {
    type: 'update',
    playerId,
    revision,
    view,
    actions,
    events: playerEvents,
    activePlayers,
    result,
    names,
    ...(Object.keys(colors).length > 0 ? { colors } : {}),
    remainingMs,
    commandId,
    ...(lesson ? { lesson } : {}),
  };
}

/** The commands that an active player can send now: what the game lists, and what a tutorial leaves. */
export function listActions<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  state: State,
  view: View,
  playerId: PlayerId,
): readonly Command[] {
  return callGame(game.id, 'getAvailableActions', () => {
    const actions = game.getAvailableActions?.(view, playerId) ?? [];
    return game.guide?.chooseActions(state, actions, playerId) ?? actions;
  });
}

/** The players of a match, and the spectator when the game can have one: everyone who may look. */
export function getViewers(
  game: { readonly spectators?: unknown },
  players: readonly PlayerId[],
): readonly PlayerId[] {
  return game.spectators === undefined ? players : [...players, SPECTATOR_ID];
}

/** The view of a player or of a spectator. */
export function viewOf<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  state: State,
  playerId: PlayerId,
): View {
  if (playerId !== SPECTATOR_ID) {
    return callGame(game.id, 'getPlayerView', () => game.getPlayerView(state, playerId));
  }
  const spectators = spectatorsOf(game);
  return callGame(game.id, 'spectators.getView', () => spectators.getView(state));
}

/** The events as a player or a spectator may know them. Those that they must not see are left out. */
export function eventsOf<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  events: readonly Event[],
  playerId: PlayerId,
): PlayerEvent[] {
  const known = (look: (event: Event) => PlayerEvent | null) =>
    events.map(look).filter((event) => event !== null);
  if (playerId !== SPECTATOR_ID) {
    return callGame(game.id, 'getPlayerEvent', () =>
      known((event) => game.getPlayerEvent(event, playerId)),
    );
  }
  const spectators = spectatorsOf(game);
  return callGame(game.id, 'spectators.getEvent', () =>
    known((event) => spectators.getEvent(event)),
  );
}

function spectatorsOf<Rules>(game: {
  readonly id: string;
  readonly spectators?: Rules;
}): NonNullable<Rules> {
  if (game.spectators == null) {
    const message = `The game "${game.id}" does not say what a spectator sees.`;
    throw new PlatformError('NO_SPECTATORS', message);
  }
  return game.spectators;
}
