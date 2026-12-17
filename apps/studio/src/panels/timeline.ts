import { getValidRevisions } from '@boardgame-studio/state-engine';
import type { MatchReport } from '@boardgame-studio/studio-protocol';

export interface TimelineEvent {
  readonly json: string;
  /** Who sees the whole event. `null` means everybody. */
  readonly all: readonly string[] | null;
  /** Who sees only a part of it. */
  readonly partly: readonly string[];
}

export interface TimelineEntry {
  readonly revision: number;
  /** The player who sent the command, or `null` when nobody did. */
  readonly player: string | null;
  readonly title: string;
  readonly events: readonly TimelineEvent[];
  /** Says that a later undo took it back. */
  readonly isUndone: boolean;
}

/** Describes the history of a match, from the newest to the oldest entry. */
export function createTimeline({ saved, sights }: MatchReport): TimelineEntry[] {
  const { history, players } = saved;
  const valid = new Set(getValidRevisions(history));
  return history
    .map((entry, index): TimelineEntry => {
      const { revision } = entry;
      if (entry.kind === 'undo') {
        const title = `Undo, back to revision ${entry.to}`;
        return { revision, player: null, title, events: [], isUndone: false };
      }
      const events = entry.events.map((event, at): TimelineEvent => {
        const { all = [], partly = [] } = sights[index]?.[at] ?? {};
        const json = JSON.stringify(event);
        return { json, all: all.length === players.length ? null : all, partly };
      });
      const isCommand = entry.kind === 'command';
      return {
        revision,
        player: isCommand ? entry.playerId : null,
        title: isCommand ? JSON.stringify(entry.command) : `Time is over: ${entry.limitId}`,
        events,
        isUndone: !valid.has(revision),
      };
    })
    .reverse();
}
