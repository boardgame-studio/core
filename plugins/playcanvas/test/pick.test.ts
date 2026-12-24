import { describe, expect, it } from 'vitest';
import { hitLevel, pick, type Ray } from '../src/playcanvas/pick.js';

const down = (x: number, z: number): Ray => ({
  origin: { x, y: 10, z },
  direction: { x: 0, y: -1, z: 0 },
});
const target = (id: string, x: number, height = 1) => ({
  id,
  at: { x, y: 0, z: 0 },
  radius: 1,
  height,
});

describe('pick', () => {
  it('finds a thing from above, and nothing beside it', () => {
    expect(pick(down(0.5, 0), [target('a', 0)])).toBe('a');
    expect(pick(down(1.5, 0), [target('a', 0)])).toBeNull();
  });

  it('finds the first thing on the way', () => {
    const slope = Math.SQRT1_2;
    const ray: Ray = { origin: { x: -10, y: 10, z: 0 }, direction: { x: slope, y: -slope, z: 0 } };
    expect(pick(ray, [target('back', 3), target('front', -1, 3)])).toBe('front');
    expect(pick(ray, [target('back', 3), target('front', -4)])).toBeNull();
  });

  it('finds nothing behind the eye', () => {
    const up: Ray = { origin: { x: 0, y: 10, z: 0 }, direction: { x: 0, y: 1, z: 0 } };
    expect(pick(up, [target('a', 0)])).toBeNull();
    expect(hitLevel(up, 0)).toBeNull();
  });

  it('hits a level', () => {
    expect(hitLevel(down(2, 3), 1)).toEqual({ x: 2, y: 1, z: 3 });
  });
});
