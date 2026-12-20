import type {
  GameCommand,
  GameDefinition,
  GameEvent,
  GameResult,
  PlayerId,
} from '@boardgame-studio/sdk';
import { callGame } from './position.js';

/**
 * What one player may know at one revision. It has the shape of an update of the renderer protocol,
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
  /** How many milliseconds the active players have left, measured when the host sends it, or `null`. */
  readonly remainingMs: number | null;
  /** The ID of this player's command that made this revision, or `null` when something else made it. */
  readonly commandId: string | null;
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
 * server send the same thing.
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
  { names = {}, canAct = true, remainingMs = null, commandId = null }: PlayerUpdateOptions = {},
): PlayerUpdate<View, Command, PlayerEvent> {
  const { revision, state, activePlayers, result, events } = moment;
  const view = callGame(game.id, 'getPlayerView', () => game.getPlayerView(state, playerId));
  const actions =
    canAct && activePlayers.includes(playerId)
      ? callGame(
          game.id,
          'getAvailableActions',
          () => game.getAvailableActions?.(view, playerId) ?? [],
        )
      : [];
  const playerEvents = callGame(game.id, 'getPlayerEvent', () =>
    events.map((event) => game.getPlayerEvent(event, playerId)).filter((event) => event !== null),
  );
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
    remainingMs,
    commandId,
  };
}
