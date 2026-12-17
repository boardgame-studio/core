import { describe, expect, it } from 'vitest';
import {
  createTurnOrder,
  getPlayerAfter,
  isJsonValue,
  nextTurn,
  reverseTurns,
  startRound,
  type TurnOrder,
} from '../src/index.js';

const players = ['ana', 'boris', 'ceca', 'dule'];

/** Returns the current player and the round after each of the next turns. */
function follow(order: TurnOrder, turns: number, isSkipped?: (playerId: string) => boolean) {
  const seen: string[] = [];
  let current = order;
  for (let turn = 0; turn < turns; turn++) {
    current = nextTurn(current, isSkipped);
    seen.push(`${current.current} ${current.round}`);
  }
  return seen;
}

describe('turn order', () => {
  it('goes around the table and counts rounds', () => {
    const order = createTurnOrder(players);
    expect(order).toMatchObject({ current: 'ana', round: 1 });
    expect(follow(order, 5)).toEqual(['boris 1', 'ceca 1', 'dule 1', 'ana 2', 'boris 2']);
  });

  it('counts rounds from the first player, not from the first seat', () => {
    expect(follow(createTurnOrder(players, 'ceca'), 4)).toEqual([
      'dule 1',
      'ana 1',
      'boris 1',
      'ceca 2',
    ]);
  });

  it('can change direction', () => {
    const order = reverseTurns(createTurnOrder(players));
    expect(order.current).toBe('ana');
    expect(follow(order, 4)).toEqual(['dule 1', 'ceca 1', 'boris 1', 'ana 2']);
    expect(reverseTurns(order)).toEqual(createTurnOrder(players));
  });

  it('skips players, and still counts a round when its first player is skipped', () => {
    const isOut = (playerId: string) => playerId === 'ana' || playerId === 'ceca';
    expect(follow(createTurnOrder(players), 3, isOut)).toEqual(['boris 1', 'dule 1', 'boris 2']);
  });

  it('returns to the same player when everyone else is skipped', () => {
    expect(follow(createTurnOrder(players), 1, (playerId) => playerId !== 'ana')).toEqual([
      'ana 2',
    ]);
    expect(follow(createTurnOrder(['ana']), 2)).toEqual(['ana 2', 'ana 3']);
  });

  it('starts a round with a chosen player', () => {
    const order = startRound(createTurnOrder(players), 'ceca');
    expect(order).toMatchObject({ current: 'ceca', first: 'ceca', round: 2 });
    expect(follow(order, 4).at(-1)).toBe('ceca 3');
  });

  it('refuses players that do not exist, and a turn for nobody', () => {
    const order = createTurnOrder(players);
    const error = expect.objectContaining({ code: 'INVALID_ARGUMENT' }) as Error;
    expect(() => createTurnOrder([])).toThrow(error);
    expect(() => createTurnOrder(players, 'zoran')).toThrow(error);
    expect(() => startRound(order, 'zoran')).toThrow(error);
    expect(() => nextTurn(order, () => true)).toThrow(error);
  });

  it('is plain JSON data', () => {
    expect(isJsonValue(nextTurn(createTurnOrder(players)))).toBe(true);
  });
});

describe('getPlayerAfter', () => {
  it('counts seats in both directions and continues after the last one', () => {
    expect([1, 2, 3, 4, 5, -1, -5].map((seats) => getPlayerAfter(players, 'ceca', seats))).toEqual([
      'dule',
      'ana',
      'boris',
      'ceca',
      'dule',
      'boris',
      'boris',
    ]);
    expect(getPlayerAfter(['ana', 'boris'], 'boris')).toBe('ana');
  });

  it('refuses an unknown player and a seat that is not an integer', () => {
    expect(() => getPlayerAfter(players, 'ema')).toThrow(/player "ema"/);
    expect(() => getPlayerAfter(players, 'ana', 0.5)).toThrow(/seat 0.5/);
  });
});
