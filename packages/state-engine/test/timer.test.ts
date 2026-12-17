import { accept, reject } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import {
  createSession,
  MatchTimer,
  replayMatch,
  type Clock,
  type SubmitResult,
} from '../src/index.js';
import { treasure, type Event } from './treasure-game.js';

const DIG = { type: 'DIG' };
const start = (game: typeof treasure = treasure) =>
  createSession(game, { players: ['ana', 'boris'], seed: 'timer', allowUndo: true });
type Session = ReturnType<typeof start>;
const dig = (session: Session) => session.submit(session.activePlayers[0] ?? '', DIG);

/** A clock that moves only when the test says so. */
class FakeClock implements Clock {
  #time = 1_000_000;
  #calls: { at: number; callback: () => void }[] = [];

  now() {
    return this.#time;
  }

  schedule(callback: () => void, milliseconds: number) {
    const call = { at: this.#time + milliseconds, callback };
    this.#calls.push(call);
    return () => {
      this.#calls = this.#calls.filter((other) => other !== call);
    };
  }

  advance(seconds: number) {
    const end = this.#time + seconds * 1000;
    for (;;) {
      const next = this.#calls.filter(({ at }) => at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.#calls = this.#calls.filter((other) => other !== next);
      this.#time = next.at;
      next.callback();
    }
    this.#time = end;
  }

  get waiting() {
    return this.#calls.length;
  }
}

describe('submitTimeout', () => {
  it('applies the consequence and becomes a part of the history', () => {
    const session = start();
    const [playerId] = session.activePlayers;
    const limitId = session.timeLimit?.id ?? '';
    expect(session.submitTimeout(limitId)).toEqual({
      ok: true,
      revision: 1,
      events: [{ type: 'SLEPT', playerId, lost: 0 }],
    });
    expect(session.activePlayers).not.toContain(playerId);
    expect(session.history).toMatchObject([{ kind: 'timeout', revision: 1, limitId }]);
  });

  it('is refused when the limit does not apply anymore', () => {
    const session = start();
    const limitId = session.timeLimit?.id ?? '';
    dig(session);
    const before = session.save();
    expect(session.submitTimeout(limitId)).toMatchObject({
      ok: false,
      error: { source: 'engine', code: 'STALE_TIMEOUT' },
    });
    expect(session.save()).toEqual(before);
  });

  it('cannot be sent by a player', () => {
    const session = start();
    for (const type of ['timeout', 'TIMEOUT', 'SLEPT']) {
      const command = { type, kind: 'timeout', limitId: session.timeLimit?.id };
      expect(session.submit(session.activePlayers[0] ?? '', command)).toMatchObject({
        ok: false,
        error: { code: 'INVALID_COMMAND' },
      });
    }
  });

  it('is the same in a replay, and can be undone', () => {
    const session = start();
    for (let turn = 0; turn < 3; turn++) {
      dig(session);
      session.submitTimeout(session.timeLimit?.id ?? '');
    }
    const replay = replayMatch(treasure, JSON.parse(JSON.stringify(session.save())));
    expect(replay.difference).toBeNull();
    expect(replay.steps.at(-1)?.state).toEqual(session.state);
    session.undo();
    expect(session.state).toEqual(replay.steps[5]?.state);
  });

  it('reports mistakes in the rules', () => {
    const withTimer = (change: Partial<NonNullable<typeof treasure.timer>>) =>
      start({
        ...treasure,
        timer: {
          getTimeLimit: () => ({ id: 'a', seconds: 1 }),
          onTimeout: (state) => accept(state),
          ...change,
        },
      });
    expect(() => withTimer({ getTimeLimit: () => ({ id: 'a', seconds: 0.5 }) })).toThrow(
      /time limit of 0.5 seconds/,
    );
    const refusing = withTimer({ onTimeout: () => reject('NO', 'No.') });
    expect(() => refusing.submitTimeout('a')).toThrow(/"onTimeout" refused the timeout: No\./);
    expect(refusing.revision).toBe(0);
  });
});

describe('MatchTimer', () => {
  function startTimer(session: Session) {
    const clock = new FakeClock();
    const outcomes: SubmitResult<Event>[] = [];
    const timer = new MatchTimer(session, clock, (outcome) => outcomes.push(outcome));
    return { clock, outcomes, timer };
  }

  it('reports a timeout exactly when the time is over, again and again', () => {
    const session = start();
    const { clock, outcomes, timer } = startTimer(session);
    expect(timer.deadline).toBe(clock.now() + 30_000);
    clock.advance(29.999);
    expect(session.revision).toBe(0);
    clock.advance(0.001);
    expect(session.revision).toBe(1);
    expect(outcomes).toHaveLength(1);
    clock.advance(60);
    expect(session.revision).toBe(3);
    expect(clock.waiting).toBe(1);
  });

  it('starts again for the next player', () => {
    const session = start();
    const { clock, timer } = startTimer(session);
    clock.advance(20);
    dig(session);
    timer.update();
    clock.advance(29);
    expect(session.revision).toBe(1);
    clock.advance(1);
    expect(session.revision).toBe(2);
  });

  it('continues while the same limit applies', () => {
    const session = start();
    const { clock, timer } = startTimer(session);
    clock.advance(20);
    timer.update();
    clock.advance(10);
    expect(session.revision).toBe(1);
  });

  it('does nothing when the match moved on without an update', () => {
    const session = start();
    const { clock, outcomes } = startTimer(session);
    dig(session);
    clock.advance(30);
    expect(outcomes).toEqual([]);
    expect(session.revision).toBe(1);
    expect(clock.waiting).toBe(1);
  });

  it('stops at the end of the match, without a limit, and on request', () => {
    const session = start();
    const { clock, timer } = startTimer(session);
    while (session.status === 'active') dig(session);
    timer.update();
    expect(timer.deadline).toBeNull();
    expect(clock.waiting).toBe(0);

    const untimed = { ...treasure };
    delete untimed.timer;
    expect(startTimer(start(untimed)).clock.waiting).toBe(0);

    const other = startTimer(start());
    other.timer.stop();
    expect(other.clock.waiting).toBe(0);
  });
});
