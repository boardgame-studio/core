import type { GameCommand, GameEvent } from '@boardgame-studio/game-sdk';
import { describeEventByDefault } from '@boardgame-studio/presentation-sdk';
import type { HistoryEntry } from '@boardgame-studio/state-engine';
import type { LogEntry } from '@boardgame-studio/studio-protocol';
import type { AnyAdapter, AnyGame } from './game-modules.js';

type Entry = HistoryEntry<GameCommand, GameEvent>;

/**
 * Writes the log of moves in the words of the game, for one player at a time. Each line comes from
 * the player's own version of an event, so the log keeps the secrets of the others. It remembers
 * the lines, because the history only grows.
 */
export class MoveLog {
  readonly #game: AnyGame;
  readonly #adapter: AnyAdapter | null;
  readonly #names: Readonly<Record<string, string>>;
  readonly #known = new WeakMap<Entry, Map<string, readonly string[]>>();

  constructor(game: AnyGame, adapter: AnyAdapter | null, names: Readonly<Record<string, string>>) {
    this.#game = game;
    this.#adapter = adapter;
    this.#names = names;
  }

  /** Returns one entry for each command or timeout. An undo has no entry. */
  write(history: readonly Entry[], viewer: string): LogEntry[] {
    return history.flatMap((entry): LogEntry[] => {
      if (entry.kind === 'undo') return [];
      return [
        {
          revision: entry.revision,
          player: entry.kind === 'command' ? entry.playerId : null,
          lines: [...this.#describe(entry, viewer)],
        },
      ];
    });
  }

  #describe(entry: Entry & { readonly events: readonly GameEvent[] }, viewer: string) {
    let byViewer = this.#known.get(entry);
    if (!byViewer) {
      byViewer = new Map();
      this.#known.set(entry, byViewer);
    }
    const known = byViewer.get(viewer);
    if (known) return known;
    const context = { playerId: viewer, names: this.#names };
    const lines = entry.events.flatMap((event) => {
      const seen = this.#game.getPlayerEvent(event, viewer);
      if (seen === null) return [];
      const line = this.#adapter?.describeEvent
        ? this.#adapter.describeEvent(seen, context)
        : describeEventByDefault(seen, context);
      return line === null ? [] : [line];
    });
    byViewer.set(viewer, lines);
    return lines;
  }
}
