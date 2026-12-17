import { describe, expect, it } from 'vitest';
import { describeStatus } from '../src/index.js';

const input = {
  playerId: 'a',
  activePlayers: ['a'],
  result: null,
  names: { a: 'Ana', b: 'Boris', c: 'Ceca' },
};

describe('describeStatus', () => {
  it.each([
    [{}, 'Your turn, Ana'],
    [{ activePlayers: ['b'] }, 'Waiting for Boris'],
    [{ activePlayers: ['b', 'c'] }, 'Waiting for Boris and Ceca'],
    [{ activePlayers: ['b', 'c', 'd'] }, 'Waiting for Boris, Ceca, and d'],
    [{ result: { winners: ['b'] } }, 'Boris wins'],
    [{ result: { winners: ['a', 'b'] } }, 'Ana and Boris share the win'],
    [{ result: { winners: [] } }, 'Nobody wins'],
  ])('describes %j', (change, text) => {
    expect(describeStatus({ ...input, ...change })).toBe(text);
  });
});
