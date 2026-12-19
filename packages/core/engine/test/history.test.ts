import { describe, expect, it } from 'vitest';
import { createSession } from '../src/index.js';
import { treasure } from './treasure-game.js';

const DIG = { type: 'DIG' };
const start = () => createSession(treasure, { players: ['ana', 'boris'], seed: 'history' });
const active = (session: ReturnType<typeof start>) => session.activePlayers[0] ?? '';

describe('revisions and history', () => {
  it('grow by one with each accepted command', () => {
    const session = start();
    const first = active(session);
    session.submit(first, DIG, { commandId: 'a' });
    session.submit(first, DIG);
    const second = active(session);
    session.submit(second, DIG);
    expect(session.revision).toBe(2);
    expect(session.history).toMatchObject([
      {
        kind: 'command',
        revision: 1,
        playerId: first,
        commandId: 'a',
        command: DIG,
        events: [{ type: 'DUG', playerId: first }],
      },
      { revision: 2, playerId: second, events: [{ type: 'DUG', playerId: second }] },
    ]);
    expect(session.history[1]).not.toHaveProperty('commandId');
  });

  it('cannot be changed from outside', () => {
    const session = start();
    session.submit(active(session), DIG);
    (session.history as unknown[]).pop();
    expect(session.history).toHaveLength(1);
    expect(() => {
      (session.history[0] as { revision: number }).revision = 9;
    }).toThrow(TypeError);
  });
});

describe('a repeated command ID', () => {
  it('returns the first outcome without a second move', () => {
    const session = start();
    const playerId = active(session);
    const first = session.submit(playerId, DIG, { commandId: 'a', expectedRevision: 0 });
    session.submit(active(session), DIG);
    expect(session.submit(playerId, DIG, { commandId: 'a', expectedRevision: 0 })).toEqual(first);
    expect(session.revision).toBe(2);
  });

  it('also returns a refusal, even when the command would be accepted now', () => {
    const session = start();
    const other = active(session) === 'ana' ? 'boris' : 'ana';
    const refused = session.submit(other, DIG, { commandId: 'a' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'NOT_ACTIVE' } });
    session.submit(active(session), DIG);
    expect(session.submit(other, DIG, { commandId: 'a' })).toEqual(refused);
    expect(session.submit(other, DIG, { commandId: 'b' }).ok).toBe(true);
  });

  it('belongs to one player and does not reveal the outcome to another', () => {
    const session = start();
    const first = active(session);
    session.submit(first, DIG, { commandId: 'a' });
    const second = active(session);
    const outcome = session.submit(second, DIG, { commandId: 'a' });
    expect(outcome).toMatchObject({ ok: true, revision: 2, events: [{ playerId: second }] });
  });
});

describe('an expected revision', () => {
  it('refuses a command that was meant for an older state', () => {
    const session = start();
    session.submit(active(session), DIG, { expectedRevision: 0 });
    expect(session.submit(active(session), DIG, { expectedRevision: 0 })).toEqual({
      ok: false,
      error: {
        source: 'engine',
        code: 'STALE_REVISION',
        message: 'The match is at revision 1, not 0.',
        details: { revision: 1 },
      },
    });
    expect(session.submit(active(session), DIG, { expectedRevision: 1 }).ok).toBe(true);
  });
});
