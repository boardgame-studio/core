import { PlatformError } from './errors.js';
import type { GameCommand } from './game-definition.js';
import type { PlayerId } from './player.js';
import type { Random } from './random.js';

/** What a player knows when they choose a command. It contains no secrets of other players. */
export interface PlayerChoice<View, Command> {
  readonly playerId: PlayerId;
  readonly view: View;
  /** The legal commands, or an empty list when the game does not list them. */
  readonly actions: readonly Command[];
  /** Random numbers for this player. They have no effect on the randomness of the game. */
  readonly random: Random;
  /**
   * How long the agent may think about this move, in milliseconds, when the host gives it a budget.
   * After that the host plays a random legal move instead, so an agent that searches should stop in
   * time.
   */
  readonly timeLimit?: number;
}

/**
 * A computer player.
 *
 * To keep matches reproducible, an agent uses only the data that it receives.
 */
export interface PlayerAgent<View, Command> {
  /** Chooses a legal command. It can take its time, for example to ask a language model. */
  chooseCommand(choice: PlayerChoice<View, Command>): Command | Promise<Command>;
  /**
   * The time this agent needs for one move, in milliseconds, when it needs another budget than the
   * host's default of 5 seconds.
   */
  readonly timeLimit?: number;
}

/** A computer player that picks any legal command. It works for every game that lists its actions. */
export const randomAgent = {
  chooseCommand<Command>({ playerId, actions, random }: PlayerChoice<unknown, Command>): Command {
    if (actions.length === 0) {
      throw new PlatformError(
        'NO_AVAILABLE_ACTIONS',
        `"${playerId}" must act, but the game lists no commands. A random player needs a game with "getAvailableActions".`,
      );
    }
    return random.pick(actions);
  },
};

/** An agent of any game, as a host finds it in the agents module of a game. */
export type AnyAgent = PlayerAgent<unknown, GameCommand>;

/** Says whether a value is an agent: an object with a `chooseCommand` method. */
export function isAgent(value: unknown): value is AnyAgent {
  return (
    typeof value === 'object' &&
    value !== null &&
    'chooseCommand' in value &&
    typeof value.chooseCommand === 'function'
  );
}

/**
 * The agents that the agents module of a game exports, by their export names, in the order of the
 * module. Other exports are left out.
 */
export function findAgents(module: Readonly<Record<string, unknown>>): Map<string, AnyAgent> {
  return new Map(
    Object.entries(module).filter((entry): entry is [string, AnyAgent] => isAgent(entry[1])),
  );
}
