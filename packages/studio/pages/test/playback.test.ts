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
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ isPlaying: false, speed: 1 });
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

  it('leaves out the places that a quick hand has left already', () => {
    const show = vi.fn();
    const onChange = vi.fn();
    const player = new Player(show, onChange);
    for (const revision of [40, 30, 20, 10, 0]) player.jump(revision);
    // The handle is where the hand is, and only one picture is on its way.
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ target: 0 });
    expect(show.mock.calls).toEqual([[40, 1]]);
    player.handleShown(40, 50);
    expect(show.mock.calls).toEqual([
      [40, 1],
      [0, 1],
    ]);
    player.handleShown(0, 50);
    expect(onChange.mock.lastCall?.[0]).toMatchObject({ target: undefined });
    vi.advanceTimersByTime(10_000);
    expect(show).toHaveBeenCalledTimes(2);
  });

  it('does not wait long for a slow picture', () => {
    const show = vi.fn();
    const player = new Player(show, vi.fn());
    player.jump(40);
    player.jump(5);
    vi.advanceTimersByTime(250);
    expect(show).toHaveBeenLastCalledWith(5, 1);
  });
});
