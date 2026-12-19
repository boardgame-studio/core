import type {
  GameCommand,
  GameDefinition,
  GameEvent,
  GameResult,
  PlayerId,
} from '@boardgame-studio/sdk';
import { replayMatch } from '@boardgame-studio/core-engine';
import { MatchAssertionError } from './assertion-error.js';

/**
 * What the client of one player gets at one revision. It has the shape of an update of the
 * renderer protocol, so a test can give it to the renderer testkit.
 */
export interface PlayerUpdate<View, Command, Event> {
  readonly type: 'update';
  readonly playerId: PlayerId;
  readonly revision: number;
  readonly view: View;
  readonly actions: readonly Command[];
  /** What happened since the revision before, as this player may know it. */
  readonly events: readonly Event[];
  readonly activePlayers: readonly PlayerId[];
  readonly result: GameResult | null;
  readonly names: Readonly<Record<PlayerId, string>>;
  readonly deadline: null;
}

/**
 * Plays a saved match again, and returns what the client of one player gets at each revision,
 * from the start. A client can be tested with it without running the rules in the test: record a
 * match in the Studio, and play it to the client message by message.
 *
 * Throws a `MatchAssertionError` when the game no longer plays the saved match in the same way.
 */
export function getPlayerUpdates<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  savedMatch: unknown,
  playerId: PlayerId,
  { names = {} }: { readonly names?: Readonly<Record<PlayerId, string>> } = {},
): PlayerUpdate<View, Command, PlayerEvent>[] {
  const { steps, difference } = replayMatch(game, savedMatch);
  if (difference) {
    throw new MatchAssertionError(
      `The game plays the saved match differently from revision ${difference.revision}: "${difference.path}" was ${JSON.stringify(difference.expected)} and is now ${JSON.stringify(difference.actual)}.`,
      difference.expected,
      difference.actual,
    );
  }
  return steps.map(({ state, activePlayers, result, entry }, revision) => {
    const view = game.getPlayerView(state, playerId);
    const events = entry === null || entry.kind === 'undo' ? [] : entry.events;
    return {
      type: 'update',
      playerId,
      revision,
      view,
      actions: activePlayers.includes(playerId)
        ? (game.getAvailableActions?.(view, playerId) ?? [])
        : [],
      events: events.flatMap((event) => game.getPlayerEvent(event, playerId) ?? []),
      activePlayers,
      result,
      names,
      deadline: null,
    };
  });
}
