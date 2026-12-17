import {
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type PlayerId,
  type RandomState,
} from '@boardgame-studio/game-sdk';
import { seal } from './data.js';

/** The match at one moment, with everything that follows from its state. */
export interface Position<State> {
  readonly state: State;
  readonly random: RandomState;
  readonly result: GameResult | null;
  /** Always empty when the match is over. */
  readonly activePlayers: readonly PlayerId[];
}

/** The parts of a game that change the match. They do not depend on what players see. */
export type Rules<State, Command extends GameCommand, Event extends GameEvent> = Pick<
  GameDefinition<State, Command, Event, unknown, unknown>,
  'id' | 'commandSchema' | 'transition' | 'getActivePlayers' | 'getGameResult'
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
  if (result !== null) return { state, random, result, activePlayers: [] };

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
  return { state, random, result, activePlayers };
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

function invalidData(gameId: string, problem: string): PlatformError {
  return new PlatformError('INVALID_GAME_DATA', `In the game "${gameId}", ${problem}.`);
}
