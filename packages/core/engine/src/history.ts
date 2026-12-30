import type { PlayerId } from '@boardgame-studio/sdk';

/**
 * One change to a match. The entry at index 0 created revision 1, and so on.
 *
 * It contains secrets. Filter its events for each player with `getPlayerEvents`.
 */
export type HistoryEntry<Command, Event> =
  CommandEntry<Command, Event> | TimeoutEntry<Event> | UndoEntry;

export interface CommandEntry<Command, Event> {
  readonly kind: 'command';
  readonly revision: number;
  readonly playerId: PlayerId;
  readonly commandId?: string;
  readonly command: Command;
  readonly events: readonly Event[];
}

/** A time limit that was over. No player sent it. */
export interface TimeoutEntry<Event> {
  readonly kind: 'timeout';
  readonly revision: number;
  readonly limitId: string;
  readonly events: readonly Event[];
}

/** Takes the match back to an earlier revision. The entries in between stay in the history. */
export interface UndoEntry {
  readonly kind: 'undo';
  readonly revision: number;
  /** The revision whose state is valid again. */
  readonly to: number;
  /** The player who took back their own command. It is missing when the host did it. */
  readonly playerId?: PlayerId;
  readonly commandId?: string;
}

/** The events of the change that an entry records, with all secrets. An undo and the start have none. */
export function getEntryEvents<Event>(
  entry: HistoryEntry<unknown, Event> | null,
): readonly Event[] {
  return entry === null || entry.kind === 'undo' ? [] : entry.events;
}

/**
 * Returns the revisions that lead to the current state, from the start of the match. Revisions that
 * were undone are left out.
 */
export function getValidRevisions(history: readonly HistoryEntry<unknown, unknown>[]): number[] {
  const revisions = [0];
  for (const entry of history) {
    if (entry.kind === 'undo') revisions.length = revisions.indexOf(entry.to) + 1;
    else revisions.push(entry.revision);
  }
  return revisions;
}

/**
 * Returns a match that has only the entries that count: those that were taken back are gone, together
 * with the undo, and the others get new numbers without gaps. The end of the match stays the same. Data that is no
 * match comes back as it is, because `replayMatch` explains what is wrong with it.
 */
export function withoutUndone<
  Match extends {
    readonly revision: number;
    readonly history: readonly HistoryEntry<unknown, unknown>[];
  },
>(match: Match): Match {
  const isMatch: boolean = Array.isArray(match.history);
  if (!isMatch || !match.history.some(({ kind }) => kind === 'undo')) return match;
  const valid = new Set(getValidRevisions(match.history));
  const history = match.history
    .filter(({ kind, revision }) => kind !== 'undo' && valid.has(revision))
    .map((entry, index) => ({ ...entry, revision: index + 1 }));
  return { ...match, revision: history.length, history };
}
