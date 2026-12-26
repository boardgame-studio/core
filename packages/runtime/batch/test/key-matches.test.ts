import { describe, expect, it } from 'vitest';
import { findKeyMatches, type SimulationReport } from '../src/index.js';

type Match = SimulationReport['matches'][number];
const match = (index: number, turns: number, scores: Match['scores'], winners = [0]): Match => ({
  ...{ index, turns, scores, winners, seed: `s#${index}` },
  ...{ commands: turns * 2, failure: null, metrics: {} },
});
const reasonsOf = (matches: readonly Match[]) =>
  findKeyMatches(matches).map(({ match: { index }, reasons, gap }) => [index, reasons, gap]);

describe('the key matches', () => {
  it('are the ends of the scale, each match once', () => {
    const matches = [
      match(0, 20, [10, 9]),
      match(1, 8, [30, 5]),
      match(2, 40, [10, 5]),
      match(3, 8, [12, 6]),
    ];
    expect(reasonsOf(matches)).toEqual([
      [1, ['quickest', 'clearest'], 25],
      [2, ['longest'], 5],
      [0, ['closest'], 1],
    ]);
  });

  it('compare the winner with the next player, also when the fewest points win', () => {
    const matches = [match(0, 9, [3, 40, 20]), match(1, 9, [60, 2, 4], [1])];
    expect(reasonsOf(matches)).toEqual([
      [0, ['quickest', 'longest', 'clearest'], 17],
      [1, ['closest'], 2],
    ]);
  });

  it('need no scores, and leave out matches without an end', () => {
    const stopped: Match = { ...match(1, 1, null), winners: null };
    const failed: Match = { ...match(2, 99, null), failure: { code: 'X', message: 'x' } };
    expect(reasonsOf([match(0, 9, null), stopped, failed])).toEqual([
      [0, ['quickest', 'longest'], null],
    ]);
    expect(findKeyMatches([stopped])).toEqual([]);
  });
});
