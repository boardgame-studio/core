import {
  PlatformError,
  randomBot,
  type AnyBot,
  type BotEntry,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameMetric,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { createSession } from '@boardgame-studio/runtime-headless';

/** What to play. It is plain data, so a report can keep it and another computer can repeat it. */
export interface Experiment {
  /** The seed of every match comes from this one. */
  readonly seed: string;
  readonly matches: number;
  /** The ID of a bot for each seat. The number of bots is the number of players. */
  readonly bots: readonly string[];
  /** The options of the game, the same in every match. */
  readonly options?: unknown;
  /**
   * Moves every bot one seat on after each match. It separates how good a bot is from how good a
   * seat is. The seats are only shared equally when `matches` is a multiple of the number of bots.
   */
  readonly rotateSeats?: boolean;
  /** Stops a match that does not end. The default is 10,000. */
  readonly maxCommands?: number;
}

/** A game with the bots that it offers, as `findBots` returns them. */
export interface BatchGame<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  readonly game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>;
  readonly bots: ReadonlyMap<string, BotEntry>;
  /** What the game tracks, as `findMetrics` returns it. */
  readonly metrics?: readonly GameMetric<State, Event>[];
}

export interface BatchSeat {
  /** `p1` is always the first seat, whichever bot sits there. */
  readonly playerId: PlayerId;
  readonly bot: string;
  /** The place of the bot in `Experiment.bots`. It tells two seats with the same bot apart. */
  readonly entry: number;
}

/** What decides one match, before it is played. */
export interface MatchPlan {
  /** The number of the match, from 0. */
  readonly index: number;
  readonly seed: string;
  readonly seats: readonly BatchSeat[];
}

/** Says who sits where in a match, and with which seed. It does not depend on other matches. */
export function planMatch(
  { seed, matches, bots, rotateSeats = false }: Experiment,
  index: number,
): MatchPlan {
  if (!Number.isSafeInteger(index) || index < 0 || index >= matches) {
    throw invalid(`The experiment has ${matches} matches, from 0, so it has no match ${index}.`);
  }
  const entries = bots.map((bot, entry) => ({ bot, entry }));
  const start = rotateSeats ? bots.length - (index % bots.length) : 0;
  return {
    index,
    seed: `${seed}#${index}`,
    seats: [...entries.slice(start), ...entries.slice(0, start)].map((seated, seat) => ({
      playerId: `p${seat + 1}`,
      ...seated,
    })),
  };
}

/** The bot that every game has which lists its actions. The game page offers it with this ID. */
const RANDOM_ID = 'Random';

/**
 * Finds the bots of an experiment, and throws a `PlatformError` when no match of it could start:
 * an unknown bot, options that do not fit, or a wrong number of players.
 */
export function prepare<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  { game, bots }: BatchGame<State, Command, Event, View, Options, PlayerEvent>,
  experiment: Experiment,
): ReadonlyMap<string, AnyBot> {
  if (!Number.isSafeInteger(experiment.matches) || experiment.matches < 1) {
    throw invalid(`Expected a number of matches from 1, but got ${experiment.matches}.`);
  }
  const { maxCommands } = experiment;
  if (maxCommands !== undefined && (!Number.isSafeInteger(maxCommands) || maxCommands < 0)) {
    throw invalid(`Expected a number of commands from 0, but got ${maxCommands}.`);
  }
  const offered = new Map([...bots].map(([id, { bot }]) => [id, bot]));
  if (game.getAvailableActions && !offered.has(RANDOM_ID)) offered.set(RANDOM_ID, randomBot);
  const unknown = experiment.bots.find((id) => !offered.has(id));
  if (unknown !== undefined) {
    const known = [...offered.keys()].map((id) => `"${id}"`).join(', ') || 'none';
    throw invalid(`The game "${game.id}" has no bot "${unknown}". Its bots: ${known}.`);
  }

  try {
    const { seed, seats } = planMatch(experiment, 0);
    createSession(game, { seed, players: playersOf(seats), options: experiment.options });
  } catch (error) {
    // Anything else can be a mistake in the game that only some seeds show. Matches record it.
    if (error instanceof PlatformError && SETUP_CODES.includes(error.code)) throw error;
  }
  return offered;
}

const SETUP_CODES = ['INVALID_PLAYERS', 'INVALID_OPTIONS'];

export function playersOf(seats: readonly BatchSeat[]): PlayerId[] {
  return seats.map(({ playerId }) => playerId);
}

export function invalid(message: string): PlatformError {
  return new PlatformError('INVALID_ARGUMENT', message);
}
