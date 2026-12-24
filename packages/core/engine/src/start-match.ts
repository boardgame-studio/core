import {
  createRandom,
  PlatformError,
  SPECTATOR_ID,
  z,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { copy, seal } from './data.js';
import { callGame, createPosition, type Position } from './position.js';
import type { MatchInfo } from './saved-match.js';

export interface MatchSetup {
  /** The players in seat order. */
  readonly players: readonly PlayerId[];
  /** The same seed and commands always give the same match. */
  readonly seed: string;
  /** Checked with the game's `optionsSchema`. */
  readonly options?: unknown;
  /** Allows `GameSession.undo`. It is off by default. */
  readonly allowUndo?: boolean;
  /** The git commit of the game's code, when it is known. Saved matches mention it. */
  readonly gameCommit?: string;
}

/** Checks the setup and calculates the first position. */
export function startMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  {
    players: givenPlayers,
    options: givenOptions = {},
    seed,
    allowUndo = false,
    gameCommit,
  }: MatchSetup,
): { readonly info: MatchInfo; readonly position: Position<State> } {
  const players = checkPlayers(game, givenPlayers);
  const options = checkOptions(game, givenOptions);
  const random = createRandom(seed);
  const state = callGame(game.id, 'setup', () => game.setup({ players, options, random }));
  return {
    info: {
      players,
      seed,
      options,
      allowUndo,
      ...(gameCommit === undefined ? {} : { gameCommit }),
    },
    position: createPosition(game, players, state, random.getState()),
  };
}

export function checkPlayers(
  game: { readonly id: string; readonly players: { readonly min: number; readonly max: number } },
  players: readonly PlayerId[],
): readonly PlayerId[] {
  const { min, max } = game.players;
  if (players.length < min || players.length > max) {
    const range = min === max ? `${min}` : `${min} to ${max}`;
    throw new PlatformError(
      'INVALID_PLAYERS',
      `The game "${game.id}" needs ${range} players, but got ${players.length}.`,
    );
  }
  if (new Set(players).size !== players.length) {
    throw new PlatformError('INVALID_PLAYERS', 'Every player needs a different ID.');
  }
  if (players.includes(SPECTATOR_ID)) {
    throw new PlatformError('INVALID_PLAYERS', `A player cannot have the ID "${SPECTATOR_ID}".`);
  }
  return seal([...players], 'players');
}

export function checkOptions<Options>(
  game: { readonly id: string; readonly optionsSchema: z.ZodType<Options> },
  options: unknown,
): Options {
  const result = game.optionsSchema.safeParse(options);
  if (!result.success) {
    throw new PlatformError(
      'INVALID_OPTIONS',
      `The options do not fit the game "${game.id}":\n${z.prettifyError(result.error)}`,
    );
  }
  return seal(copy(result.data), 'options');
}
