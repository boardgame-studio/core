import {
  findNonJson,
  PlatformError,
  restoreRandom,
  z,
  type GameCommand,
  type GameEvent,
  type JsonValue,
  type PlayerId,
  type TransitionResult,
} from '@boardgame-studio/sdk';
import { copy, seal } from './data.js';
import { callGame, createPosition, invalidData, type Position, type Rules } from './position.js';

/** Explains why a command was refused. It is safe to show to the player who sent the command. */
export interface CommandError {
  /** `rules` when the game refused the command, and `engine` when it never reached the game. */
  readonly source: 'engine' | 'rules';
  /**
   * A stable code. The engine uses `MATCH_OVER`, `INVALID_COMMAND`, `NOT_ACTIVE`,
   * `STALE_REVISION`, and `STALE_TIMEOUT`. Each game has its own codes.
   */
  readonly code: string;
  readonly message: string;
  readonly details?: JsonValue;
}

export type Applied<State, Command, Event> =
  | {
      readonly ok: true;
      readonly command: Command;
      readonly events: readonly Event[];
      readonly position: Position<State>;
    }
  | Refusal;

/** Calculates what a command does. The given position does not change. */
export function applyCommand<State, Command extends GameCommand, Event extends GameEvent>(
  game: Rules<State, Command, Event>,
  players: readonly PlayerId[],
  position: Position<State>,
  playerId: PlayerId,
  input: unknown,
): Applied<State, Command, Event> {
  if (position.result !== null) return refuse('MATCH_OVER', 'The match is over.');

  const parsed = game.commandSchema.safeParse(input);
  if (!parsed.success) {
    return refuse('INVALID_COMMAND', `The command is not valid:\n${z.prettifyError(parsed.error)}`);
  }
  const problem = findNonJson(parsed.data);
  if (problem !== null) {
    return refuse(
      'INVALID_COMMAND',
      `The command has a value that JSON cannot hold: "${problem}".`,
    );
  }
  if (!position.activePlayers.includes(playerId)) {
    return refuse('NOT_ACTIVE', 'You cannot act now.');
  }

  const command = seal(copy(parsed.data), 'command');
  // A new generator for each attempt, so that a refused command does not use up random numbers.
  const random = restoreRandom(position.random);
  const result: TransitionResult<State, Event> = callGame(game.id, 'transition', () =>
    game.transition(position.state, command, { playerId, random }),
  );
  if (!result.ok) {
    return { ok: false, error: { source: 'rules', ...seal(result.error, 'error') } };
  }
  return {
    ok: true,
    command,
    events: seal(result.events, 'events'),
    position: createPosition(game, players, result.state, random.getState()),
  };
}

/** Calculates what happens when a time limit is over. The given position does not change. */
export function applyTimeout<State, Command extends GameCommand, Event extends GameEvent>(
  game: Rules<State, Command, Event>,
  players: readonly PlayerId[],
  position: Position<State>,
  limitId: string,
): Omit<Extract<Applied<State, Command, Event>, { ok: true }>, 'command'> | Refusal {
  const { timer } = game;
  if (!timer || position.timeLimit?.id !== limitId) {
    return refuse('STALE_TIMEOUT', 'This time limit does not apply anymore.');
  }
  const random = restoreRandom(position.random);
  const result = callGame(game.id, 'onTimeout', () => timer.onTimeout(position.state, { random }));
  if (!result.ok) {
    throw invalidData(game.id, `"onTimeout" refused the timeout: ${result.error.message}`);
  }
  return {
    ok: true,
    events: seal(result.events, 'events'),
    position: createPosition(game, players, result.state, random.getState()),
  };
}

interface Refusal {
  readonly ok: false;
  readonly error: CommandError;
}

export function refuse(code: string, message: string): Refusal {
  return { ok: false, error: { source: 'engine', code, message } };
}

/** Makes sure that an action never starts while another one is running. */
export class Lock {
  #busy = false;

  run<Result>(action: () => Result): Result {
    if (this.#busy) {
      throw new PlatformError('SESSION_BUSY', 'A game must not use the session that runs it.');
    }
    this.#busy = true;
    try {
      return action();
    } finally {
      this.#busy = false;
    }
  }
}
