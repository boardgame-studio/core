import { describe, expect, it } from 'vitest';
import { measureMetric, type GameMetric, type MatchMetric } from '../src/index.js';
import { findMetricProblem } from '../src/metrics.js';

const metric: MatchMetric<number, never> = {
  id: 'size',
  name: 'Size',
  description: 'The size.',
  measure: ({ state }) => state,
};
const match = { state: 7, events: [], players: ['ana', 'boris'] };

describe('the metrics of a game', () => {
  it('measure the match, or each player', () => {
    expect(measureMetric(metric, match)).toEqual([7]);
    const own: GameMetric<number, never> = {
      ...metric,
      perPlayer: true,
      measure: ({ players }, playerId) => players.indexOf(playerId),
    };
    expect(measureMetric(own, match)).toEqual([0, 1]);
    expect(measureMetric({ ...metric, measure: () => null }, match)).toEqual([null]);
  });

  it.each([
    [
      'throws',
      () => {
        throw new Error('broken');
      },
      /"size" failed: broken/,
    ],
    ['is not a number', () => NaN, /"size" failed: it returned NaN/],
  ])('name the metric that %s', (_name, measure, message) => {
    expect(() => measureMetric({ ...metric, measure }, match)).toThrow(message);
  });

  it('need an ID, a name and a definition, and each ID once', () => {
    expect(findMetricProblem([metric])).toBeNull();
    for (const wrong of [{ id: 'Bad id' }, { name: ' ' }, { description: '' }, { version: 0 }])
      expect(findMetricProblem([{ ...metric, ...wrong }])).toEqual(expect.any(String));
    expect(findMetricProblem([metric, metric])).toMatch(/size/);
  });
});
