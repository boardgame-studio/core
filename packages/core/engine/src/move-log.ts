import {
  describeEventByDefault,
  type DescribeEvent,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type PlayerId,
} from '@boardgame-studio/sdk';
import type { HistoryEntry } from './history.js';
import { eventsOf } from './player-update.js';

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
type Entry = HistoryEntry<GameCommand, GameEvent>;

/** One command or timeout, as one player may read it. */
export interface MoveLogEntry {
  readonly revision: number;
  /** The player who sent the command, or `null` for a timeout. */
  readonly player: PlayerId | null;
  /** One sentence for each event that the viewer sees, in the words of the game. */
  readonly lines: string[];
}

/**
 * Writes the log of moves in the words of the game, for one player at a time. Each line comes from
 * the player's own version of an event, so the log keeps the secrets of the others. It remembers
 * the lines, because the history only grows.
 */
export class MoveLog {
  readonly #game: AnyGame;
  readonly #words: DescribeEvent;
  readonly #names: Readonly<Record<string, string>>;
  readonly #known = new WeakMap<Entry, Map<string, readonly string[]>>();

  /** `describe` gives the words of the game. Without it, the log uses the default words. */
  constructor(
    game: AnyGame,
    describe: DescribeEvent | null,
    names: Readonly<Record<string, string>>,
  ) {
    this.#game = game;
    this.#words = describe ?? describeEventByDefault;
    this.#names = names;
  }

  /** Returns one entry for each command or timeout. An undo has no entry. */
  write(history: readonly Entry[], viewer: string): MoveLogEntry[] {
    return history.flatMap((entry): MoveLogEntry[] => {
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
    const lines = eventsOf(this.#game, entry.events, viewer).flatMap((seen) => {
      const line = this.#words(seen, context);
      return line === null ? [] : [line];
    });
    byViewer.set(viewer, lines);
    return lines;
  }
}
