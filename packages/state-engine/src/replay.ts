import {
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameResult,
  type PlayerId,
} from '@boardgame-studio/game-sdk';
import { applyCommand, applyTimeout } from './apply-command.js';
import { findDifference, type Difference } from './compare.js';
import type { CommandEntry, HistoryEntry, TimeoutEntry } from './history.js';
import type { Position, Rules } from './position.js';
import { ENGINE_VERSION, parseSavedMatch } from './saved-match.js';
import { startMatch } from './start-match.js';

/** The match at one revision. It contains all secrets. */
export interface ReplayStep<State, Command, Event> {
  readonly state: State;
  readonly activePlayers: readonly PlayerId[];
  readonly result: GameResult | null;
  /** What led to this revision. It is `null` at the start of the match. */
  readonly entry: HistoryEntry<Command, Event> | null;
}

/** The first place where the replay does not match the saved match. */
export interface ReplayDifference extends Difference {
  readonly revision: number;
}

export interface Replay<State, Command, Event> {
  /** Reasons why the replay may differ, such as another version of the game. */
  readonly warnings: readonly string[];
  /**
   * The match at each revision, so `steps[0]` is the start.
   *
   * After a difference, the steps end at the last revision that could be calculated.
   */
  readonly steps: readonly ReplayStep<State, Command, Event>[];
  /** `null` when the replay is identical to the saved match. */
  readonly difference: ReplayDifference | null;
}

/**
 * Plays a saved match again from its seed and commands, and compares it with the original.
 *
 * Throws a `PlatformError` when the data is not valid, when it belongs to another game, or when the
 * match cannot start with this version of the game.
 */
export function replayMatch<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  savedMatch: unknown,
): Replay<State, Command, Event> {
  const saved = parseSavedMatch(game, savedMatch);
  const warnings: string[] = [];
  if (saved.game.version !== game.version) {
    warnings.push(
      `The match was played with version ${saved.game.version} of the game, but this is version ${game.version}.`,
    );
  }
  if (saved.engineVersion !== ENGINE_VERSION) {
    warnings.push(
      `The match was played with version ${saved.engineVersion} of the engine, but this is version ${ENGINE_VERSION}.`,
    );
  }

  const { info, position } = startMatch(game, saved);
  const history = saved.history as readonly HistoryEntry<Command, Event>[];
  const { positions, difference } = runHistory(game, info.players, position, history);
  const last = positions.at(-1) ?? position;
  return {
    warnings,
    steps: positions.map(({ state, activePlayers, result }, revision) => ({
      state,
      activePlayers,
      result,
      entry: history[revision - 1] ?? null,
    })),
    difference: difference ?? compareEnd(saved, last),
  };
}

/** Calculates the position at each revision. It stops at the first difference. */
export function runHistory<State, Command extends GameCommand, Event extends GameEvent>(
  game: Rules<State, Command, Event>,
  players: readonly PlayerId[],
  start: Position<State>,
  history: readonly HistoryEntry<Command, Event>[],
): { readonly positions: Position<State>[]; readonly difference: ReplayDifference | null } {
  const positions = [start];
  let current = start;
  for (const entry of history) {
    const { revision } = entry;
    if (entry.kind === 'undo') {
      current = positions[entry.to] ?? current;
      positions.push(current);
      continue;
    }
    const applied = tryEntry(game, players, current, entry);
    if (typeof applied === 'string') {
      const difference = { revision, path: entry.kind, expected: 'accepted', actual: applied };
      return { positions, difference };
    }
    current = applied.position;
    positions.push(current);
    const difference = findDifference(entry.events, applied.events, 'events');
    if (difference) return { positions, difference: { revision, ...difference } };
  }
  return { positions, difference: null };
}

/** Returns a text with the reason when the command or the timeout does not work. */
function tryEntry<State, Command extends GameCommand, Event extends GameEvent>(
  game: Rules<State, Command, Event>,
  players: readonly PlayerId[],
  position: Position<State>,
  entry: CommandEntry<Command, Event> | TimeoutEntry<Event>,
) {
  try {
    const applied =
      entry.kind === 'timeout'
        ? applyTimeout(game, players, position, entry.limitId)
        : applyCommand(game, players, position, entry.playerId, entry.command);
    return applied.ok ? applied : `${applied.error.code}: ${applied.error.message}`;
  } catch (error) {
    if (error instanceof PlatformError) return `${error.code}: ${error.message}`;
    throw error;
  }
}

/** Compares the calculated end of a match with the known one. */
export function compareEnd(
  known: { readonly revision: number; readonly state: unknown; readonly random: unknown },
  end: Position<unknown>,
): ReplayDifference | null {
  const difference =
    findDifference(known.state, end.state, 'state') ??
    findDifference(known.random, end.random, 'random');
  return difference && { revision: known.revision, ...difference };
}
