import { afterEach, describe, expect, it, vi } from 'vitest';
import { FrameTimes } from '../src/stats.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('FrameTimes', () => {
  it('remembers only the last frames', () => {
    vi.useFakeTimers({ toFake: ['performance'] });
    const times = new FrameTimes();
    const add = (milliseconds: number) => {
      times.measure(() => vi.advanceTimersByTime(milliseconds));
    };
    expect([times.average, times.longest]).toEqual([0, 0]);
    add(2);
    add(10);
    expect([times.average, times.longest]).toEqual([6, 10]);
    for (let frame = 0; frame < 60; frame++) add(4);
    expect([times.average, times.longest]).toEqual([4, 4]);
  });
});
