import { describe, expect, it } from 'vitest';
import {
  addResources,
  addScore,
  createScores,
  removeResources,
  type ResourceCounts,
} from '../src/index.js';

type Resource = 'wood' | 'stone';

describe('resources', () => {
  const stock: ResourceCounts<Resource> = { wood: 2 };

  it('are added, including new kinds', () => {
    expect(addResources(stock, { wood: 1, stone: 3 })).toEqual({ wood: 3, stone: 3 });
    expect(stock).toEqual({ wood: 2 });
  });

  it('are removed only when there are enough of every kind', () => {
    expect(removeResources(stock, { wood: 2 })).toEqual({ wood: 0 });
    expect(removeResources(stock, { wood: 3 })).toBeNull();
    expect(removeResources(stock, { wood: 1, stone: 1 })).toBeNull();
  });

  it('refuse negative and fractional amounts', () => {
    expect(() => removeResources(stock, { wood: -1 })).toThrow(/from 0/);
    expect(() => addResources(stock, { wood: 0.5 })).toThrow(/from 0/);
  });
});

describe('scores', () => {
  it('start at 0 and change for one player', () => {
    const scores = createScores(['ana', 'boris']);
    expect(scores).toEqual({ ana: 0, boris: 0 });
    expect(addScore(addScore(scores, 'ana', 5), 'ana', -2)).toEqual({ ana: 3, boris: 0 });
    expect(() => addScore(scores, 'zoran', 1)).toThrow(/no score/);
  });
});
