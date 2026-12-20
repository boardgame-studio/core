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
