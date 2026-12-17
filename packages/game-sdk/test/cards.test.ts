import { describe, expect, it } from 'vitest';
import {
  createPlayingCards,
  createRandom,
  dealCards,
  drawCards,
  isJsonValue,
  rankOf,
  removeCards,
  suitOf,
  viewHands,
} from '../src/index.js';

describe('playing cards', () => {
  it('are 52 different cards with a suit and a rank', () => {
    const cards = createPlayingCards();
    expect(new Set(cards).size).toBe(52);
    expect(cards).toContain('TH');
    expect([rankOf('QS'), suitOf('QS')]).toEqual(['Q', 'S']);
  });
});

describe('decks and hands', () => {
  it('draw from the top', () => {
    expect(drawCards(['a', 'b', 'c'], 2)).toEqual({ drawn: ['a', 'b'], deck: ['c'] });
    expect(drawCards([], 0)).toEqual({ drawn: [], deck: [] });
    expect(() => drawCards(['a'], 2)).toThrow('Cannot draw 2 cards from a deck of 1.');
    expect(() => drawCards(['a'], -1)).toThrow();
  });

  it('deal one card at a time', () => {
    expect(dealCards([1, 2, 3, 4, 5], ['ana', 'boris'], 2)).toEqual({
      hands: { ana: [1, 3], boris: [2, 4] },
      deck: [5],
    });
  });

  it('deal a whole deck without losing a card', () => {
    const deck = createRandom('deal').shuffle(createPlayingCards());
    const { hands, deck: rest } = dealCards(deck, ['ana', 'boris', 'ceca', 'dule'], 13);
    expect(rest).toEqual([]);
    expect(Object.values(hands).flat().sort()).toEqual([...deck].sort());
  });

  it('remove one copy of each card, or nothing at all', () => {
    const hand = ['a', 'b', 'a'];
    expect(removeCards(hand, ['a'])).toEqual(['b', 'a']);
    expect(removeCards(hand, ['a', 'a'])).toEqual(['b']);
    expect(removeCards(hand, ['b', 'b'])).toBeNull();
    expect(hand).toEqual(['a', 'b', 'a']);
  });

  it('hide the cards of other players', () => {
    const view = viewHands({ ana: ['QS', 'AH'], boris: ['2C'] }, 'ana');
    expect(view).toEqual({
      ana: { count: 2, cards: ['QS', 'AH'] },
      boris: { count: 1, cards: null },
    });
    expect(JSON.stringify(view)).not.toContain('2C');
    expect(isJsonValue(view)).toBe(true);
  });
});
