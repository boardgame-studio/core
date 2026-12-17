import type { GameCommand, GameDefinition, GameEvent } from '@boardgame-studio/game-sdk';
import { replayMatch } from '@boardgame-studio/state-engine';
import { MatchAssertionError } from './assertion-error.js';

/**
 * Plays a saved match again and checks that it ends in the same way.
 *
 * Use it with a match from `GameSession.save`, for example to keep a real match as a test.
 */
export function expectReplay<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  savedMatch: unknown,
): void {
  const { difference, warnings } = replayMatch(game, savedMatch);
  if (!difference) return;
  const { path, revision, expected, actual } = difference;
  throw new MatchAssertionError(
    [
      `The replay is different at revision ${revision}: "${path}" was ${JSON.stringify(expected)} and is now ${JSON.stringify(actual)}.`,
      ...warnings,
    ].join('\n'),
    expected,
    actual,
  );
}
