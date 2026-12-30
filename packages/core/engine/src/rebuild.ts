import {
  PlatformError,
  TAKE_BACK,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
} from '@boardgame-studio/sdk';
import { findDifference } from './compare.js';
import { getValidRevisions, type HistoryEntry } from './history.js';
import type { ReplayDifference } from './replay.js';
import { parseSavedMatch } from './saved-match.js';
import { createSession, type GameSession } from './session.js';

export interface RebuiltSession<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
> {
  /**
   * The new match. Its revision is lower than that of the saved match when a command does not work
   * any more.
   */
  readonly session: GameSession<State, Command, Event, View, Options, PlayerEvent>;
  /** The first place where the new match is not the same as the saved one, or `null`. */
  readonly difference: ReplayDifference | null;
}

/**
 * Plays a saved match again as a new match, with the rules as they are now.
 *
 * `restoreSession` continues with the saved state, so the rules must be the same. This function is
 * for a developer who changes the rules during a match. It repeats all commands for as long as the
 * rules accept them.
 *
 * Throws a `PlatformError` when the data is not valid, when it belongs to another game, or when the
 * match cannot start with these rules.
 */
export function rebuildSession<
  State,
  Command extends GameCommand,
  Event extends GameEvent,
  View,
  Options,
  PlayerEvent extends GameEvent,
>(
  game: GameDefinition<State, Command, Event, View, Options, PlayerEvent>,
  savedMatch: unknown,
  { gameCommit }: { readonly gameCommit?: string | undefined } = {},
): RebuiltSession<State, Command, Event, View, Options, PlayerEvent> {
  const { players, seed, options, allowUndo, history, state } = parseSavedMatch(game, savedMatch);
  const session = createSession(game, {
    players,
    seed,
    options,
    allowUndo,
    ...(gameCommit !== undefined && { gameCommit }),
  });
  let difference: ReplayDifference | null = null;
  for (const entry of history) {
    const { revision } = entry;
    const problem = repeat(session, entry);
    if (problem !== null) {
      difference ??= { revision, path: entry.kind, expected: 'accepted', actual: problem };
      return { session, difference };
    }
    const repeated = session.history.at(-1);
    if (!difference && entry.kind !== 'undo' && repeated && repeated.kind !== 'undo') {
      const changed = findDifference(entry.events, repeated.events, 'events');
      difference = changed && { revision, ...changed };
    }
  }
  if (!difference) {
    const changed = findDifference(state, session.state, 'state');
    difference = changed && { revision: session.revision, ...changed };
  }
  return { session, difference };
}

/** The part of a session that repeats a match. */
interface Repeatable {
  readonly history: readonly HistoryEntry<unknown, unknown>[];
  submit(
    playerId: PlayerId,
    command: unknown,
  ): { ok: true } | { ok: false; error: { code: string; message: string } };
  submitTimeout(limitId: string): ReturnType<Repeatable['submit']>;
  undo(steps: number): number;
}

/** Returns a text with the reason when the entry does not work any more. */
function repeat(session: Repeatable, entry: HistoryEntry<unknown, unknown>): string | null {
  try {
    if (entry.kind === 'undo') {
      if (entry.playerId === undefined) {
        const valid = getValidRevisions(session.history);
        session.undo(valid.length - 1 - valid.indexOf(entry.to));
        return null;
      }
      return problemOf(session.submit(entry.playerId, TAKE_BACK));
    }
    return problemOf(
      entry.kind === 'timeout'
        ? session.submitTimeout(entry.limitId)
        : session.submit(entry.playerId, entry.command),
    );
  } catch (error) {
    if (error instanceof PlatformError) return `${error.code}: ${error.message}`;
    throw error;
  }
}

const problemOf = (outcome: ReturnType<Repeatable['submit']>): string | null =>
  outcome.ok ? null : `${outcome.error.code}: ${outcome.error.message}`;
