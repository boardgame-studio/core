import {
  createRandom,
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type Bot,
  type PlayerChoice,
  type PlayerId,
  type SeededRandom,
} from '@boardgame-studio/sdk';
import { createSession, type GameSession, type MatchSetup } from '@boardgame-studio/core-engine';

interface Limits extends MatchSetup {
  /** Stops a match that does not end. The default is 10,000. */
  readonly maxCommands?: number;
}

export interface RunOptions<View, Command> extends Limits {
  /** Chooses the next command of an active player. */
  readonly choose: (choice: PlayerChoice<View, Command>) => Command;
}

export interface PlayOptions<View, Command> extends Limits {
  /** Returns the computer player for a seat. It is called once for each player. */
  readonly bots: (playerId: PlayerId) => Bot<View, Command>;
}

export interface StartOptions<Session> {
  /**
   * Gets the session before the first move. When the match breaks and `playMatch` throws, the
   * session still has everything up to the last command that worked.
   */
  readonly onStart?: (session: Session) => void;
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
  { choose, ...limits }: RunOptions<View, Command>,
): GameSession<State, Command, Event, View, Options, PlayerEvent> {
  const choices = playByChoices(game, limits);
  let step = choices.next();
  while (!step.done) step = choices.next(choose(step.value));
  return step.value;
}

/** Plays a match to the end with computer players that may need time. See `runMatch`. */
export async function playMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  {
    bots,
    onStart,
    ...limits
  }: PlayOptions<View, Command> &
    StartOptions<GameSession<State, Command, Event, View, Options, PlayerEvent>>,
): Promise<GameSession<State, Command, Event, View, Options, PlayerEvent>> {
  const botOf = new Map<PlayerId, Bot<View, Command>>();
  const choices = playByChoices(game, limits, onStart);
  let step = choices.next();
  while (!step.done) {
    const { playerId } = step.value;
    const bot = botOf.get(playerId) ?? bots(playerId);
    botOf.set(playerId, bot);
    step = choices.next(await bot.chooseCommand(step.value));
  }
  return step.value;
}

/** Yields each choice of a match, and continues with the command that it gets back. */
function* playByChoices<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  { maxCommands = 10_000, ...setup }: Limits,
  onStart?: (session: GameSession<State, Command, Event, View, Options, PlayerEvent>) => void,
): Generator<
  PlayerChoice<View, Command>,
  GameSession<State, Command, Event, View, Options, PlayerEvent>,
  Command
> {
  if (!Number.isSafeInteger(maxCommands) || maxCommands < 0) {
    throw new PlatformError(
      'INVALID_ARGUMENT',
      `Expected a number of commands from 0, but got ${maxCommands}.`,
    );
  }
  const session = createSession(game, setup);
  onStart?.(session);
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

    const command = yield {
      playerId,
      view: session.getPlayerView(playerId),
      actions: session.getAvailableActions(playerId),
      random,
    };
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
