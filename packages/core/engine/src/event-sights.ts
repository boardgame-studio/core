import type { GameCommand, GameDefinition, GameEvent, PlayerId } from '@boardgame-studio/sdk';
import { findDifference } from './compare.js';
import type { HistoryEntry } from './history.js';

/** Who can see an event. */
export interface EventSight {
  /** The players who see the whole event. */
  readonly all: PlayerId[];
  /** The players who see a changed event, such as one without the value of a card. */
  readonly partly: PlayerId[];
}

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
type Entry = HistoryEntry<GameCommand, GameEvent>;

/** Finds out who can see each event. It remembers the answers, because the history only grows. */
export class SightFinder {
  readonly #game: AnyGame;
  readonly #players: readonly string[];
  readonly #known = new WeakMap<Entry, EventSight[]>();

  constructor(game: AnyGame, players: readonly string[]) {
    this.#game = game;
    this.#players = players;
  }

  /** Returns one list for each entry, with one item for each of its events. */
  find(history: readonly Entry[]): EventSight[][] {
    return history.map((entry) => {
      const known = this.#known.get(entry);
      if (known) return known;
      const sights = entry.kind === 'undo' ? [] : entry.events.map((event) => this.#look(event));
      this.#known.set(entry, sights);
      return sights;
    });
  }

  #look(event: GameEvent): EventSight {
    const all: string[] = [];
    const partly: string[] = [];
    for (const player of this.#players) {
      const seen = this.#game.getPlayerEvent(event, player);
      if (seen === null) continue;
      (findDifference(event, seen, 'event') ? partly : all).push(player);
    }
    return { all, partly };
  }
}
