import { describe, expect, it } from 'vitest';
import { bounce, easeBack, linear, Motion } from '../src/playcanvas/motion.js';

describe('Motion', () => {
  it('moves from 0 to 1, and says when it is over', async () => {
    const motion = new Motion(() => 1);
    const values: number[] = [];
    const over = motion.play((value) => values.push(value), { duration: 100, easing: linear });
    motion.advance(25);
    motion.advance(25);
    expect(motion.isMoving).toBe(true);
    motion.advance(60);
    await over;
    expect(values).toEqual([0, 0.25, 0.5, 1]);
    expect(motion.isMoving).toBe(false);
  });

  it('waits, and follows the speed', () => {
    const motion = new Motion(() => 2);
    let last = -1;
    void motion.play((value) => (last = value), { duration: 100, delay: 100, easing: linear });
    motion.advance(50);
    expect(last).toBe(0);
    motion.advance(25);
    expect(last).toBe(0.5);
  });

  it('puts everything at its end when it must finish, or when nobody looks', async () => {
    let speed = 1;
    const motion = new Motion(() => speed);
    const values: number[] = [];
    const over = motion.play((value) => values.push(value), { duration: 1000 });
    motion.finish();
    await over;
    speed = Infinity;
    await motion.play((value) => values.push(value), { duration: 1000 });
    expect(values).toEqual([0, 1, 1]);
  });

  it.each([easeBack, bounce])('ends each easing at its place', (easing) => {
    expect(easing(0)).toBeCloseTo(0);
    expect(easing(1)).toBeCloseTo(1);
  });
});
