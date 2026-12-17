import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Player } from '../src/game/playback.js';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('the playback of a replay', () => {
  it('shows the next revision after the one before, until the end', () => {
    const show = vi.fn();
    const onChange = vi.fn();
    const player = new Player(show, onChange);
    player.play(0);
    expect(show).toHaveBeenLastCalledWith(1, 1);
    vi.advanceTimersByTime(10_000);
    expect(show).toHaveBeenCalledTimes(1);
    player.handleShown(1, 2);
    vi.advanceTimersByTime(600);
    expect(show).toHaveBeenLastCalledWith(2, 1);
    player.handleShown(2, 2);
    expect(onChange).toHaveBeenLastCalledWith({ isPlaying: false, speed: 1 });
  });

  it('can be faster', () => {
    const show = vi.fn();
    const player = new Player(show, vi.fn());
    player.setSpeed(2);
    player.play(0);
    player.handleShown(1, 5);
    vi.advanceTimersByTime(300);
    expect(show).toHaveBeenLastCalledWith(2, 2);
  });

  it('stops when the developer stops it or jumps', () => {
    const show = vi.fn();
    const player = new Player(show, vi.fn());
    player.play(0);
    player.handleShown(1, 5);
    player.jump(4);
    player.handleShown(4, 5);
    vi.advanceTimersByTime(10_000);
    expect(show.mock.calls).toEqual([
      [1, 1],
      [4, 1],
    ]);
  });
});
