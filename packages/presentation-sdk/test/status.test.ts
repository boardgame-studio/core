import { describe, expect, it } from 'vitest';
import { describeEventByDefault, describeStatus, markWinner } from '../src/index.js';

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

describe('markWinner', () => {
  it('marks only the winners of a finished match', () => {
    const result = { winners: ['a', 'b'] };
    expect(markWinner('Ana', 'a', result)).toBe('Ana (winner)');
    expect(markWinner('Ceca', 'c', result)).toBe('Ceca');
    expect(markWinner('Ana', 'a', null)).toBe('Ana');
  });
});

describe('describeEventByDefault', () => {
  const context = { playerId: 'a', names: input.names };
  const marked = { type: 'MARK_PLACED', playerId: 'b' };
  const withdrew = { type: 'WITHDREW', player: 'c' };

  it('puts the player first, and the type in words', () => {
    expect(describeEventByDefault(marked, context)).toBe('Boris: mark placed');
    expect(describeEventByDefault(withdrew, context)).toBe('Ceca: withdrew');
  });

  it('describes an event without a player by its type', () => {
    expect(describeEventByDefault({ type: 'ROUND_ENDED' }, context)).toBe('Round ended');
  });
});
