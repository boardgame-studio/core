import { describe, expect, it } from 'vitest';
import { defineMetrics, findMetrics, measureMetric, type GameMetric } from '../src/index.js';

const base = { id: 'size', name: 'Size', description: 'The size.' };
const match = { state: 7, events: [], players: ['ana', 'boris'] };
const measure = (metric: GameMetric<number, never>) => measureMetric(metric, match);

describe('the metrics of a game', () => {
  it('measure the match, or each player', () => {
    expect(measure({ ...base, measure: ({ state }) => state })).toEqual([7]);
    expect(
      measure({ ...base, perPlayer: true, measure: ({ players }, id) => players.indexOf(id) }),
    ).toEqual([0, 1]);
    expect(measure({ ...base, measure: () => null })).toEqual([null]);
  });

  it('can be yes or no, or one of a list of words', () => {
    expect(measure({ ...base, kind: 'flag', measure: ({ state }) => state > 5 })).toEqual([true]);
    const words = ['small', 'big'];
    expect(measure({ ...base, kind: 'word', words, measure: () => 'big' })).toEqual(['big']);
    expect(() => measure({ ...base, kind: 'word', words, measure: () => 'huge' })).toThrow(
      'The metric "size" failed: it returned "huge"',
    );
  });

  it('name the metric that breaks', () => {
    const breaks = () => {
      throw new Error('broken');
    };
    expect(() => measure({ ...base, measure: breaks })).toThrow(/"size" failed: broken/);
    expect(() => measure({ ...base, measure: () => NaN })).toThrow(
      /"size" failed: it returned NaN/,
    );
  });

  it('come from the default export of the module, checked', () => {
    const metric = { ...base, measure: () => 1 };
    expect(findMetrics({ default: defineMetrics([metric]) })).toEqual([metric]);
    expect(() => findMetrics({})).toThrow(/a list from "defineMetrics"/);
    const check =
      (...list: readonly unknown[]) =>
      () =>
        findMetrics({ default: list });
    expect(check(metric, metric)).toThrow(/Two metrics have the ID "size"/);
    expect(check(...Array.from({ length: 51 }, () => metric))).toThrow(/at most 50/);
    for (const [wrong, message] of [
      [null, /Metric 1 must be an object/],
      [{ ...metric, id: 'Bad id' }, /Metric 1 needs an "id"/],
      [{ ...metric, name: ' ' }, /"size" needs a "name"/],
      [{ ...metric, description: 'x'.repeat(301) }, /"size" needs a "description"/],
      [{ ...metric, version: 0 }, /"version"/],
      [{ ...metric, kind: 'date' }, /unknown "kind"/],
      [{ ...metric, kind: 'word' }, /needs "words"/],
      [{ ...metric, kind: 'word', words: ['a', 'a'] }, /needs "words"/],
      [{ ...base }, /needs a "measure" function/],
    ] as const)
      expect(check(wrong)).toThrow(message);
  });
});
