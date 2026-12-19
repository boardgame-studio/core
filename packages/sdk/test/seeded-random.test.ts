import { describe, expect, it } from 'vitest';
import { createRandom, restoreRandom, type RandomState } from '../src/index.js';

const times = <T>(count: number, action: () => T) => Array.from({ length: count }, action);

describe('golden values', () => {
  it('match the xoshiro128** reference for the state 1, 2, 3, 4', () => {
    const random = restoreRandom([1, 2, 3, 4]);
    expect(times(10, () => random.integer(0, 2 ** 32 - 1))).toEqual([
      11520, 0, 5927040, 70819200, 2031721883, 1637235492, 1287239034, 3734860849, 3729100597,
      4258142804,
    ]);
  });

  // Never update these values: a difference means that recorded matches no longer replay.
  it.each<[string, RandomState, unknown[]]>([
    [
      '',
      [1805975344, 3280043009, 3233583894, 269277868],
      [69, [6, 2, 1, 2, 3], [2, 5, 1, 7, 4, 3, 6, 8], 'b', 'y'],
    ],
    [
      'board-game',
      [1405184094, 1734954942, 4028290420, 1899251242],
      [43, [4, 4, 3, 1, 5], [2, 6, 4, 5, 7, 3, 8, 1], 'a', 'y'],
    ],
    [
      'igra-č',
      [3036892184, 3186998970, 2602882654, 2976322189],
      [7, [6, 4, 6, 2, 2], [2, 8, 1, 5, 3, 6, 4, 7], 'b', 'y'],
    ],
  ])('stay the same for the seed "%s"', (seed, state, values) => {
    const random = createRandom(seed);
    expect(random.getState()).toEqual(state);
    expect([
      random.integer(1, 100),
      random.rollDice(5),
      random.shuffle([1, 2, 3, 4, 5, 6, 7, 8]),
      random.pick(['a', 'b', 'c']),
      random.pickWeighted([
        { item: 'x', weight: 1 },
        { item: 'y', weight: 3 },
      ]),
    ]).toEqual(values);
  });
});

describe('saving and restoring', () => {
  it('continues with the same numbers after a round trip through JSON', () => {
    const original = createRandom('seed');
    original.rollDice(7);
    const saved = JSON.parse(JSON.stringify(original.getState())) as RandomState;
    const restored = restoreRandom(saved);
    expect(restored.rollDice(50)).toEqual(original.rollDice(50));
  });

  it.each([[[0, 0, 0, 0]], [[1, 2, 3]], [[1, 2, 3, -1]], [[1, 2, 3, 2 ** 32]], [[1, 2, 3, 0.5]]])(
    'rejects the state %j',
    (state) => {
      expect(() => restoreRandom(state as unknown as RandomState)).toThrow(/not valid/);
    },
  );
});

describe('helpers', () => {
  it('reach both ends of a range, evenly', () => {
    const random = createRandom('range');
    const counts = new Map<number, number>();
    for (const value of times(6000, () => random.integer(-1, 1))) {
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    expect([...counts.keys()].sort((a, b) => a - b)).toEqual([-1, 0, 1]);
    for (const count of counts.values()) expect(Math.abs(count - 2000)).toBeLessThan(200);
  });

  it('avoid modulo bias in large ranges', () => {
    // Without rejection, the lowest third of this range would appear twice as often as the others.
    const random = createRandom('bias');
    const size = 3 * 2 ** 30;
    const lowThird = times(6000, () => random.integer(0, size - 1)).filter((n) => n < size / 3);
    expect(Math.abs(lowThird.length - 2000)).toBeLessThan(200);
  });

  it('shuffle a copy that keeps every item', () => {
    const items = Object.freeze([1, 2, 3, 4, 5]);
    const random = createRandom('shuffle');
    expect(random.shuffle(items).sort((a, b) => a - b)).toEqual(items);
    expect(random.shuffle([])).toEqual([]);
  });

  it('respect weights and never pick the weight 0', () => {
    const random = createRandom('weights');
    const picked = times(4000, () =>
      random.pickWeighted([
        { item: 'never', weight: 0 },
        { item: 'rare', weight: 1 },
        { item: 'common', weight: 3 },
      ]),
    );
    expect(picked).not.toContain('never');
    expect(Math.abs(picked.filter((item) => item === 'rare').length - 1000)).toBeLessThan(150);
  });

  it('roll six-sided dice by default', () => {
    const rolls = createRandom('dice').rollDice(500);
    expect(new Set(rolls)).toEqual(new Set([1, 2, 3, 4, 5, 6]));
    expect(Math.max(...createRandom('dice').rollDice(500, 20))).toBe(20);
  });

  it('refuse arguments that make no sense', () => {
    const random = createRandom('errors');
    const before = random.getState();
    for (const action of [
      () => random.integer(2, 1),
      () => random.integer(0.5, 1),
      () => random.integer(0, 2 ** 32),
      () => random.rollDice(-1),
      () => random.rollDice(1, 0),
      () => random.pick([]),
      () => random.pickWeighted([]),
      () => random.pickWeighted([{ item: 'a', weight: 0.5 }]),
      () => random.pickWeighted([{ item: 'a', weight: 0 }]),
    ]) {
      expect(action).toThrow(expect.objectContaining({ code: 'INVALID_ARGUMENT' }));
    }
    expect(random.getState()).toEqual(before);
  });
});
