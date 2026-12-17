import { accept, reject } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import { createSession, rebuildSession } from '../src/index.js';
import { treasure } from './treasure-game.js';

const DIG = { type: 'DIG' };

function play(digs: number) {
  const session = createSession(treasure, {
    players: ['ana', 'boris'],
    seed: 'rebuild',
    allowUndo: true,
  });
  for (let dig = 0; dig < digs; dig++) session.submit(session.activePlayers[0] ?? '', DIG);
  return session;
}

describe('rebuildSession', () => {
  it('gives the same match with the same rules, also after an undo', () => {
    const original = play(3);
    original.undo(2);
    original.submit(original.activePlayers[0] ?? '', DIG);
    original.undo();
    const { session, difference } = rebuildSession(treasure, original.save());
    expect(difference).toBeNull();
    expect(session.save()).toEqual(original.save());
  });

  it('accepts another version of the game, and belongs to it then', () => {
    const { session, difference } = rebuildSession({ ...treasure, version: 9 }, play(2).save(), {
      gameCommit: 'abc',
    });
    expect(difference).toBeNull();
    expect(session.save().game).toMatchObject({ version: 9, commit: 'abc' });
  });

  it('repeats the commands with new rules, and names the first difference', () => {
    const original = play(3);
    const changed = {
      ...treasure,
      transition: (...args: Parameters<typeof treasure.transition>) => {
        const result = treasure.transition(...args);
        return result.ok ? accept(result.state, []) : result;
      },
    };
    const { session, difference } = rebuildSession(changed, original.save());
    expect(session.revision).toBe(3);
    expect(difference).toMatchObject({
      revision: 1,
      path: expect.stringContaining('events') as string,
    });
  });

  it('stops before a command that does not work any more', () => {
    let digs = 0;
    const strict = {
      ...treasure,
      transition: (...args: Parameters<typeof treasure.transition>) =>
        ++digs > 2 ? reject('TIRED', 'Nobody can dig.') : treasure.transition(...args),
    };
    const { session, difference } = rebuildSession(strict, play(4).save());
    expect(session.revision).toBe(2);
    expect(difference).toEqual({
      revision: 3,
      path: 'command',
      expected: 'accepted',
      actual: 'TIRED: Nobody can dig.',
    });
  });

  it('stops before a bug in the rules', () => {
    const broken = {
      ...treasure,
      transition: (): never => {
        throw new Error('Oops');
      },
    };
    const { session, difference } = rebuildSession(broken, play(2).save());
    expect(session.revision).toBe(0);
    expect(difference?.actual).toContain('Oops');
  });

  it('refuses a match of another game', () => {
    expect(() => rebuildSession({ ...treasure, id: 'other' }, play(1).save())).toThrow(
      'This is a match of',
    );
  });
});
