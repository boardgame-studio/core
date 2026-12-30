import { TAKE_BACK, type Move } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  createSession,
  rebuildSession,
  replayMatch,
  restoreSession,
  withoutUndone,
} from '../src/index.js';
import { treasure, type Command, type Event } from './treasure-game.js';

/** Two commands for each turn. A dig finds something new, so it stays. */
const game = {
  ...treasure,
  getActivePlayers: ({ turns }: { turns: { round: number } }) =>
    turns.round > 9 ? [] : ['ana', 'boris'],
  canTakeBack: ({ command }: Move<Command, Event>) => command.type === 'GIVE',
};
const setup = { players: ['ana', 'boris'], seed: 'back' };
const give = (to: string) => ({ type: 'GIVE' as const, to, amount: 1 });
const start = () => {
  const session = createSession(game, setup);
  for (const id of ['ana', 'boris', 'ana', 'boris']) session.submit(id, { type: 'DIG' });
  return session;
};
const has = (session: ReturnType<typeof start>, player: string) =>
  session.getPlayerUpdate(player).actions.some(({ type }) => (type as string) === 'TAKE_BACK');

describe('a player takes back their own command', () => {
  it('without the undo of the host, one after the other', () => {
    const session = start();
    const { state, random } = session.save();
    session.submit('ana', give('boris'));
    session.submit('ana', give('boris'));
    expect(has(session, 'ana')).toBe(true);
    expect(session.submit('ana', TAKE_BACK, { commandId: 'x' })).toEqual({
      ...{ ok: true, revision: 7, events: [] },
    });
    // The same ID gives the same answer, also after a restart.
    const again = restoreSession(game, structuredClone(session.save()));
    expect(again.submit('ana', TAKE_BACK, { commandId: 'x' })).toMatchObject({ revision: 7 });
    expect(session.getPlayerUpdate('ana').commandId).toBe('x');
    session.submit('ana', TAKE_BACK);
    expect(session.save()).toMatchObject({ state, random, revision: 8 });
    expect(session.history.at(-1)).toEqual({ kind: 'undo', revision: 8, to: 4, playerId: 'ana' });
    // A dig cannot be taken back.
    expect(has(session, 'ana')).toBe(false);
    expect(session.submit('ana', TAKE_BACK)).toMatchObject({
      error: { source: 'engine', code: 'NOTHING_TO_TAKE_BACK' },
    });
    expect(() => session.undo()).toThrow('does not allow undo');
  });

  it('but never the command of somebody else, and never through a bot', () => {
    const session = start();
    session.submit('ana', give('boris'));
    expect(has(session, 'boris')).toBe(false);
    expect(session.submit('boris', TAKE_BACK).ok).toBe(false);
    expect(session.getAvailableActions('ana')).toEqual([{ type: 'DIG' }]);
    expect(session.getPlayerUpdate('ana', [], { canAct: false }).actions).toEqual([]);
    session.submit('boris', give('ana'));
    expect(session.submit('ana', TAKE_BACK).ok).toBe(false);
  });

  it('only in a game that allows it', () => {
    const session = createSession(treasure, setup);
    const [player = ''] = session.activePlayers;
    session.submit(player, { type: 'DIG' });
    expect(session.submit(player, TAKE_BACK)).toMatchObject({ error: { code: 'INVALID_COMMAND' } });
  });
});

describe('a match with commands that were taken back', () => {
  const played = () => {
    const session = start();
    session.submit('ana', give('boris'));
    session.submit('ana', TAKE_BACK);
    session.submit('ana', { type: 'DIG' });
    return structuredClone(session.save());
  };
  it('can be played again, and rebuilt without the undo of the host', () => {
    const saved = played();
    expect(replayMatch(game, saved).difference).toBeNull();
    const { session, difference } = rebuildSession(game, saved);
    expect(difference).toBeNull();
    expect(session.save()).toEqual(saved);
  });
  it('loses them for a replay', () => {
    const saved = played();
    const short = withoutUndone(saved);
    expect(saved.revision).toBe(7);
    expect(short.revision).toBe(5);
    expect(short.history.map(({ kind, revision }) => `${kind} ${String(revision)}`)).toEqual(
      [1, 2, 3, 4, 5].map((revision) => `command ${String(revision)}`),
    );
    expect(replayMatch(game, short).difference).toBeNull();
    expect(withoutUndone(short)).toBe(short);
  });
});
