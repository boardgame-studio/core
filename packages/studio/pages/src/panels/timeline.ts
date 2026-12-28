import { getValidRevisions } from '@boardgame-studio/core-engine';
import type { MatchReport } from '@boardgame-studio/studio-protocol';

export interface TimelineEvent {
  readonly value: unknown;
  /** Who sees the whole event. `null` means everybody. */
  readonly all: readonly string[] | null;
  /** Who sees only a part of it. */
  readonly partly: readonly string[];
}

export interface TimelineEntry {
  readonly revision: number;
  /** The player who sent the command, or `null` when nobody did. */
  readonly player: string | null;
  /** What happened when nobody sent a command. */
  readonly title: string;
  readonly command: unknown;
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
      const nobody = { revision, player: null, command: null };
      if (entry.kind === 'undo') {
        const title = `Undo, back to revision ${entry.to}`;
        return { ...nobody, title, events: [], isUndone: false };
      }
      const events = entry.events.map((value, at): TimelineEvent => {
        const { all = [], partly = [] } = sights[index]?.[at] ?? {};
        return { value, all: all.length === players.length ? null : all, partly };
      });
      const isUndone = !valid.has(revision);
      return entry.kind === 'command'
        ? {
            ...{ revision, events, isUndone },
            ...{ player: entry.playerId, title: '', command: entry.command },
          }
        : { ...nobody, title: `Time is over: ${entry.limitId}`, events, isUndone };
    })
    .reverse();
}
