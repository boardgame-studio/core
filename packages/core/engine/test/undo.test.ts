import { describe, expect, it } from 'vitest';
import { createSession, replayMatch, restoreSession } from '../src/index.js';
import { treasure } from './treasure-game.js';

const DIG = { type: 'DIG' };
const setup = { players: ['ana', 'boris'], seed: 'undo', allowUndo: true };
type Session = ReturnType<typeof start>;

const start = (change = {}) => createSession(treasure, { ...setup, ...change });
const dig = (session: Session) => session.submit(session.activePlayers[0] ?? '', DIG);
const situation = (session: Session) => {
  const { state, random } = session.save();
  return { state, random, active: session.activePlayers, status: session.status };
};

describe('undo', () => {
  it('restores the state, the random numbers, and the active players', () => {
    const session = start();
    dig(session);
    const before = situation(session);
    const outcome = dig(session);
    expect(session.undo()).toBe(3);
    expect(situation(session)).toEqual(before);
    const again = dig(session);
    expect(again.ok && outcome.ok && again.events).toEqual(outcome.ok && outcome.events);
  });

  it('can take back several commands, in one call or in several', () => {
    const [once, twice] = [start(), start()];
    const beginning = situation(once);
    for (const session of [once, twice]) for (let move = 0; move < 4; move++) dig(session);
    expect(once.undoableSteps).toBe(4);
    once.undo(2);
    twice.undo();
    twice.undo();
    expect(situation(once)).toEqual(situation(twice));
    expect(once.undoableSteps).toBe(2);
    once.undo(2);
    expect(situation(once)).toEqual(beginning);
    expect(once.undoableSteps).toBe(0);
  });

  it('never uses a revision twice, and keeps the full history', () => {
    const session = start();
    dig(session);
    dig(session);
    session.undo();
    dig(session);
    expect(session.revision).toBe(4);
    expect(session.history.map(({ kind, revision }) => `${revision} ${kind}`)).toEqual([
      '1 command',
      '2 command',
      '3 undo',
      '4 command',
    ]);
    expect(session.history[2]).toEqual({ kind: 'undo', revision: 3, to: 1 });
    const stale = session.submit(session.activePlayers[0] ?? '', DIG, { expectedRevision: 1 });
    expect(stale).toMatchObject({ ok: false, error: { code: 'STALE_REVISION' } });
  });

  it('continues a finished match', () => {
    const session = start({ options: { target: 1 } });
    dig(session);
    expect(session.status).toBe('finished');
    session.undo();
    expect(session.status).toBe('active');
    expect(session.result).toBeNull();
  });

  it('works with saved matches and replays', () => {
    const session = start();
    for (let move = 0; move < 3; move++) dig(session);
    session.undo(2);
    dig(session);
    const saved: unknown = JSON.parse(JSON.stringify(session.save()));

    const replay = replayMatch(treasure, saved);
    expect(replay.difference).toBeNull();
    expect(replay.steps[4]?.state).toEqual(replay.steps[1]?.state);

    const restored = restoreSession(treasure, saved);
    expect(restored.undoableSteps).toBe(2);
    expect(restored.undo(2)).toBe(session.undo(2));
    expect(situation(restored)).toEqual(situation(session));
  });
});

describe('undo is refused', () => {
  const withCode = (code: string) => expect.objectContaining({ code }) as Error;

  it('unless the match allows it', () => {
    const session = start({ allowUndo: undefined });
    dig(session);
    expect(session.undoableSteps).toBe(0);
    expect(() => session.undo()).toThrow(withCode('UNDO_NOT_ALLOWED'));
  });

  it('for more commands than there are', () => {
    const session = start();
    dig(session);
    for (const steps of [0, 2, 0.5, NaN]) {
      expect(() => session.undo(steps)).toThrow(withCode('INVALID_ARGUMENT'));
    }
    expect(session.revision).toBe(1);
  });

  it('when the game is not deterministic', () => {
    let calls = 0;
    const session = createSession(
      {
        ...treasure,
        transition: (state, command, context) =>
          treasure.transition({ ...state, target: 100 + calls++ }, command, context),
      },
      setup,
    );
    dig(session);
    dig(session);
    const before = session.state;
    // The events are equal, so only the comparison of the state can notice the problem.
    expect(() => session.undo()).toThrow(withCode('NOT_DETERMINISTIC'));
    expect(session.state).toBe(before);
    expect(session.revision).toBe(2);
  });
});
