import { describe, expect, it } from 'vitest';
import { ease, getProgress, mixPoses, planEffects } from '../src/effects/motion.js';

const pose = { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 };
const effect = { kind: 'fade', nodeId: 'a' } as const;

describe('motion', () => {
  it('starts at the beginning and ends exactly at the end', () => {
    expect([0, 0.5, 1].map(ease)).toEqual([0, 0.5, 1]);
    expect(ease(0.1)).toBeLessThan(0.1);
  });

  it('knows how much of an effect is over', () => {
    const scheduled = { effect, start: 100, end: 300 };
    expect([0, 100, 200, 300, 900].map((time) => getProgress(scheduled, time))).toEqual([
      0, 0, 0.5, 1, 1,
    ]);
    const instant = { effect, start: 100, end: 100 };
    expect([99, 100].map((time) => getProgress(instant, time))).toEqual([0, 1]);
  });

  it('turns the short way', () => {
    const degrees = (value: number) => (value * Math.PI) / 180;
    const { rotation } = mixPoses(
      { ...pose, rotation: degrees(170) },
      { ...pose, rotation: degrees(-170) },
      0.5,
    );
    expect(rotation).toBeCloseTo(degrees(180));
  });

  it('keeps only highlights with reduced motion', () => {
    const plan = planEffects(
      {
        kind: 'sequence',
        effects: [
          { kind: 'move', nodeId: 'a', duration: 400 },
          { kind: 'wait', duration: 100 },
          { kind: 'highlight', nodeId: 'b', duration: 500 },
        ],
      },
      true,
    );
    expect(plan.duration).toBe(500);
    expect(plan.effects.map(({ start, end }) => [start, end])).toEqual([
      [0, 0],
      [0, 500],
    ]);
  });
});
