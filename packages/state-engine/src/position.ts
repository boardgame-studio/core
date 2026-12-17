import {
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type PlayerId,
  type RandomState,
  type TimeLimit,
} from '@boardgame-studio/game-sdk';
import { seal } from './data.js';

/** The match at one moment, with everything that follows from its state. */
export interface Position<State> {
  readonly state: State;
  readonly random: RandomState;
  readonly result: GameResult | null;
  /** Always empty when the match is over. */
  readonly activePlayers: readonly PlayerId[];
  /** Always `null` when the match is over. */
  readonly timeLimit: TimeLimit | null;
}

/** The parts of a game that change the match. They do not depend on what players see. */
export type Rules<State, Command extends GameCommand, Event extends GameEvent> = Pick<
  GameDefinition<State, Command, Event, unknown, unknown>,
  'id' | 'commandSchema' | 'transition' | 'getActivePlayers' | 'getGameResult' | 'timer'
>;

export function createPosition<State, Command extends GameCommand, Event extends GameEvent>(
  game: Rules<State, Command, Event>,
  players: readonly PlayerId[],
  newState: State,
  random: RandomState,
): Position<State> {
  const state = seal(newState, 'state');
  const result = seal(
    callGame(game.id, 'getGameResult', () => game.getGameResult(state)),
    'result',
  );
  if (result !== null) return { state, random, result, activePlayers: [], timeLimit: null };

  const activePlayers = seal(
    callGame(game.id, 'getActivePlayers', () => game.getActivePlayers(state)),
    'activePlayers',
  );
  if (activePlayers.length === 0) {
    throw invalidData(game.id, 'the match is not over, but there is no active player');
  }
  const stranger = activePlayers.find((playerId) => !players.includes(playerId));
  if (stranger !== undefined) {
    throw invalidData(game.id, `the active player "${stranger}" does not take part in the match`);
  }

  const timeLimit = seal(
    callGame(game.id, 'getTimeLimit', () => game.timer?.getTimeLimit(state) ?? null),
    'timeLimit',
  );
  if (timeLimit !== null && !isValidDuration(timeLimit.seconds)) {
    throw invalidData(game.id, `the time limit of ${timeLimit.seconds} seconds is not valid`);
  }
  return { state, random, result, activePlayers, timeLimit };
}

/** Longer delays do not fit into the timers of JavaScript. */
const MAX_SECONDS = 2_000_000;

function isValidDuration(seconds: number): boolean {
  return Number.isSafeInteger(seconds) && seconds >= 1 && seconds <= MAX_SECONDS;
}

/** Runs code of a game, and names the game and the function when it throws. */
export function callGame<Result>(gameId: string, name: string, action: () => Result): Result {
  try {
    return action();
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new PlatformError(
      'GAME_CODE_FAILED',
      `"${name}" of the game "${gameId}" failed: ${message}`,
      { cause },
    );
  }
}

export function invalidData(gameId: string, problem: string): PlatformError {
  return new PlatformError('INVALID_GAME_DATA', `In the game "${gameId}", ${problem}.`);
}
