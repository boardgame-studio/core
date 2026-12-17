import type { GameCommand, GameEvent } from '@boardgame-studio/game-sdk';
import { findDifference, type HistoryEntry } from '@boardgame-studio/state-engine';
import type { EventSight } from '@boardgame-studio/studio-protocol';
import type { AnyGame } from './game-modules.js';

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
