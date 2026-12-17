import {
  createRandom,
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
  type Random,
  type SeededRandom,
} from '@boardgame-studio/game-sdk';
import { createSession, type GameSession, type MatchSetup } from '@boardgame-studio/state-engine';

/** What a computer player knows when it chooses. It contains no secrets of other players. */
export interface Choice<View, Command> {
  readonly playerId: PlayerId;
  readonly view: View;
  /** The legal commands, or an empty list when the game does not list them. */
  readonly actions: readonly Command[];
  /** Random numbers for this player. They have no effect on the randomness of the game. */
  readonly random: Random;
}

export interface RunOptions<View, Command> extends MatchSetup {
  /** Chooses the next command of an active player. */
  readonly choose: (choice: Choice<View, Command>) => Command;
  /** Stops a match that does not end. The default is 10,000. */
  readonly maxCommands?: number;
}

/**
 * Plays a match to the end.
 *
 * The session's `status` is still `active` when the match reached `maxCommands`. When several
 * players may act at the same time, the first one in the list goes first.
 *
 * Throws a `PlatformError` when `choose` returns a command that the game refuses.
 */
export function runMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  { choose, maxCommands = 10_000, ...setup }: RunOptions<View, Command>,
): GameSession<State, Command, Event, View, Options, PlayerEvent> {
  if (!Number.isSafeInteger(maxCommands) || maxCommands < 0) {
    throw new PlatformError(
      'INVALID_ARGUMENT',
      `Expected a number of commands from 0, but got ${maxCommands}.`,
    );
  }
  const session = createSession(game, setup);
  const generators = new Map<PlayerId, SeededRandom>(
    session.players.map((playerId) => [
      playerId,
      createRandom(JSON.stringify(['player', setup.seed, playerId])),
    ]),
  );

  while (session.revision < maxCommands) {
    const [playerId] = session.activePlayers;
    const random = playerId === undefined ? undefined : generators.get(playerId);
    if (playerId === undefined || random === undefined) break;

    const command = choose({
      playerId,
      view: session.getPlayerView(playerId),
      actions: session.getAvailableActions(playerId),
      random,
    });
    const outcome = session.submit(playerId, command);
    if (!outcome.ok) {
      const { code, message } = outcome.error;
      throw new PlatformError(
        'COMMAND_REFUSED',
        `The game "${game.id}" refused ${JSON.stringify(command)} from "${playerId}" at revision ${session.revision}, with the seed "${setup.seed}". ${code}: ${message}`,
      );
    }
  }
  return session;
}
