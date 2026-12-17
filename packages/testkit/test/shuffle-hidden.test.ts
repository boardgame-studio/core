import { createRandom } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import { shuffleHidden } from '../src/index.js';

describe('shuffleHidden', () => {
  it('exchanges only the hidden cards, and loses none', () => {
    const hidden = ['a', 'b', 'c', 'd', 'e', 'f'];
    const exchange = shuffleHidden(hidden, createRandom('hidden'));
    const deck = exchange(['a', 'b', 'c']);
    const hand = exchange(['d', 'known', 'e', 'f']);
    expect(hand[1]).toBe('known');
    expect([...deck, ...hand].sort()).toEqual([...hidden, 'known'].sort());
    expect(deck).not.toEqual(['a', 'b', 'c']);
  });
});
