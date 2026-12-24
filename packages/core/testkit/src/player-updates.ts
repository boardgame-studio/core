import type { GameCommand, GameDefinition, GameEvent, PlayerId } from '@boardgame-studio/sdk';
import {
  getEntryEvents,
  getPlayerUpdate,
  replayMatch,
  type PlayerUpdate,
} from '@boardgame-studio/core-engine';
import { MatchAssertionError } from './assertion-error.js';

/**
 * What the client of one player gets at one revision. It has the shape of an update of the
 * renderer protocol, so a test can give it to the renderer testkit.
 */
export type { PlayerUpdate };

/**
 * Plays a saved match again, and returns what the client of one player gets at each revision,
 * from the start. A client can be tested with it without running the rules in the test: record a
 * match in the Studio, and play it to the client message by message.
 *
 * `SPECTATOR_ID` of the SDK gives what a spectator gets.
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
  options: Partial<Pick<PlayerUpdate<View, Command, PlayerEvent>, 'names' | 'colors'>> = {},
): PlayerUpdate<View, Command, PlayerEvent>[] {
  const { steps, difference } = replayMatch(game, savedMatch);
  if (difference) {
    throw new MatchAssertionError(
      `The game plays the saved match differently from revision ${difference.revision}: "${difference.path}" was ${JSON.stringify(difference.expected)} and is now ${JSON.stringify(difference.actual)}.`,
      difference.expected,
      difference.actual,
    );
  }
  return steps.map(({ state, activePlayers, result, entry }, revision) =>
    getPlayerUpdate(
      game,
      { revision, state, activePlayers, result, events: getEntryEvents(entry) },
      playerId,
      options,
    ),
  );
}
