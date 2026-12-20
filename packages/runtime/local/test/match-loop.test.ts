import game from '@boardgame-studio/core-test-games/marks';
import { PlatformError, randomAgent } from '@boardgame-studio/sdk';
import { describe, expect, it, vi } from 'vitest';
import { MatchLoop } from '../src/index.js';
import { FakeClock, settle } from './fakes.js';

const setup = { players: ['ana', 'boris'], seed: 'loop' };

/** A loop without a screen: each change is shown at once, or waits when `isSlow`. */
function prepare(options: { isSlow?: boolean; agents?: 'both' | 'boris' } = {}) {
  const clock = new FakeClock();
  const onError = vi.fn();
  const agents =
    options.agents === 'both' ? { ana: randomAgent, boris: randomAgent } : { boris: randomAgent };
  const create = (show: () => Promise<void> | null) =>
    new MatchLoop({ game, setup, agents, clock, onError, show });
  const loop = create(() => {
    const { revision } = loop.session;
    const wait = loop.waitUntilShown(revision);
    if (!options.isSlow) loop.reportShown(revision);
    return wait;
  });
  return { loop, clock, onError };
}

describe('MatchLoop', () => {
  it('lets computer players play a match to the end, with no screen', async () => {
    const { loop, clock, onError } = prepare({ agents: 'both' });
    loop.start(() => undefined);
    for (let move = 0; move < 9 && loop.session.status === 'active'; move++) {
      await clock.advance(600);
      await settle();
    }
    expect(loop.session.status).toBe('finished');
    expect(onError).not.toHaveBeenCalled();
  });

  it('waits until a change is shown before a computer player moves', async () => {
    const { loop, clock } = prepare({ isSlow: true });
    loop.start(() => undefined);
    loop.submit('ana', { type: 'PLACE_MARK', cell: 0 });
    await clock.advance(5000);
    await settle();
    expect(loop.session.revision).toBe(1);
    loop.reportShown(1);
    await settle();
    await clock.advance(600);
    await settle();
    expect(loop.session.revision).toBe(2);
  });

  it('goes on after the shown timeout when nobody reports the change', async () => {
    const { loop, clock } = prepare({ isSlow: true });
    loop.start(() => undefined);
    loop.submit('ana', { type: 'PLACE_MARK', cell: 0 });
    await clock.advance(10_000);
    await settle();
    await clock.advance(600);
    await settle();
    expect(loop.session.revision).toBe(2);
  });

  it('plays a random move for a computer player that is over its time limit', async () => {
    const clock = new FakeClock();
    const onError = vi.fn();
    const onNotice = vi.fn();
    const cancel = vi.fn();
    const loop = new MatchLoop({
      game,
      setup,
      clock,
      onError,
      onNotice,
      agents: { ana: { chooseCommand: () => new Promise<never>(() => undefined), cancel } },
      show: () => null,
    });
    loop.start(() => undefined);
    await clock.advance(600);
    await settle();
    await clock.advance(4999);
    await settle();
    expect(loop.session.revision).toBe(0);
    await clock.advance(1);
    await settle();
    expect(loop.session.revision).toBe(1);
    expect(cancel).toHaveBeenCalledExactlyOnceWith('ana');
    expect(onNotice).toHaveBeenCalledWith(
      'The computer player "ana" took longer than 5 s, so it played a random move.',
    );
    expect(onError).not.toHaveBeenCalled();
  });

  it('gives an agent the time that it names, and tells the agent its limit', async () => {
    const clock = new FakeClock();
    const limits: (number | undefined)[] = [];
    const loop = new MatchLoop({
      game,
      setup,
      clock,
      onError: vi.fn(),
      agentTimeLimit: 1000,
      agents: {
        ana: {
          timeLimit: 8000,
          chooseCommand: ({ timeLimit }) => {
            limits.push(timeLimit);
            return new Promise((resolve) => {
              clock.schedule(() => {
                resolve({ type: 'PLACE_MARK', cell: 4 });
              }, 7000);
            });
          },
        },
      },
      show: () => null,
    });
    loop.start(() => undefined);
    await clock.advance(600);
    await settle();
    await clock.advance(7000);
    await settle();
    expect(limits).toEqual([8000]);
    expect(loop.session.revision).toBe(1);
  });

  it('stops when an agent chooses a command that the game refuses', async () => {
    const clock = new FakeClock();
    const onError = vi.fn();
    const loop = new MatchLoop({
      game,
      setup,
      clock,
      onError,
      agents: { ana: { chooseCommand: () => ({ type: 'PLACE_MARK', cell: 99 }) } },
      show: () => null,
    });
    loop.start(() => undefined);
    await clock.advance(600);
    await settle();
    expect(onError).toHaveBeenCalledOnce();
    expect(loop.state).toBe('stopped');
  });

  it('refuses an agent for a seat that the match does not have', () => {
    const create = () =>
      new MatchLoop({
        game,
        setup,
        agents: { ceca: randomAgent },
        onError: vi.fn(),
        show: () => null,
      });
    expect(create).toThrow(PlatformError);
    expect(create).toThrow(/no seat "ceca"/);
  });
});
