import { accept, reject, type PlayerId } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import { createSession } from '../src/index.js';
import { treasure, type State } from './treasure-game.js';

const setup = { players: ['ana', 'boris'], seed: 'submit' };
type Game = typeof treasure;
type Session = ReturnType<typeof start>;

const start = (change: Partial<Game> = {}, options?: unknown) =>
  createSession({ ...treasure, ...change }, { ...setup, ...(options ? { options } : {}) });
const active = (session: Session): PlayerId => session.activePlayers[0] ?? '';
const waiting = (session: Session): PlayerId =>
  session.players.find((playerId) => !session.activePlayers.includes(playerId)) ?? '';
const dig = (session: Session) => session.submit(active(session), { type: 'DIG' });

describe('an accepted command', () => {
  it('changes the state and returns the revision and the events', () => {
    const session = start();
    const playerId = active(session);
    const result = dig(session);
    if (!result.ok) throw new Error(result.error.message);
    expect(result.revision).toBe(1);
    expect(session.revision).toBe(1);
    const [event] = result.events;
    expect(event).toMatchObject({ type: 'DUG', playerId });
    expect(session.state.scores[playerId]).toBe(event?.type === 'DUG' ? event.found : null);
    expect(active(session)).not.toBe(playerId);
  });

  it('can end the match, which then refuses further commands', () => {
    const session = start({}, { target: 1 });
    const winner = active(session);
    dig(session);
    expect(session.status).toBe('finished');
    expect(session.result?.winners).toEqual([winner]);
    expect(session.activePlayers).toEqual([]);
    expect(session.getAvailableActions(winner)).toEqual([]);
    for (const playerId of session.players) {
      expect(session.submit(playerId, { type: 'DIG' })).toMatchObject({
        ok: false,
        error: { source: 'engine', code: 'MATCH_OVER' },
      });
    }
    expect(session.revision).toBe(1);
  });

  it('does not keep a connection to the object that the caller sent', () => {
    let received: unknown;
    const session = start({
      transition: (state, command) => {
        received = command;
        return accept(state);
      },
    });
    const command = { type: 'DIG', secret: 'extra' };
    session.submit(active(session), command);
    command.type = 'CHANGED';
    expect(received).toEqual({ type: 'DIG' });
  });
});

describe('a refused command', () => {
  it.each([
    ['of the wrong player', waiting, { type: 'DIG' }, 'engine', 'NOT_ACTIVE'],
    ['with an unknown type', active, { type: 'STEAL' }, 'engine', 'INVALID_COMMAND'],
    ['without any content', active, undefined, 'engine', 'INVALID_COMMAND'],
    [
      'against the rules',
      active,
      { type: 'GIVE', to: 'boris', amount: 99 },
      'rules',
      expect.stringMatching(/NOT_ENOUGH|INVALID_RECEIVER/) as string,
    ],
  ])('%s changes nothing', (_name, getPlayer, command, source, code) => {
    const session = start();
    const twin = start();
    const before = session.state;
    expect(session.submit(getPlayer(session), command)).toMatchObject({
      ok: false,
      error: { source, code },
    });
    expect(session.state).toBe(before);
    expect(session.revision).toBe(0);
    // The random numbers must not change either, so both matches continue in the same way.
    for (let turn = 0; turn < 3; turn++) expect(dig(session)).toEqual(dig(twin));
  });

  it('checks the shape before the player, and the player before the rules', () => {
    const session = start();
    const code = (playerId: string, command: unknown) => {
      const result = session.submit(playerId, command);
      return result.ok ? null : result.error.code;
    };
    expect(code(waiting(session), { type: 'STEAL' })).toBe('INVALID_COMMAND');
    expect(code(waiting(session), { type: 'GIVE', to: 'x', amount: 1 })).toBe('NOT_ACTIVE');
    expect(code(active(session), { type: 'GIVE', to: 'x', amount: 1 })).toBe('INVALID_RECEIVER');
  });

  it('includes the details from the game', () => {
    const session = start({ transition: () => reject('NO', 'No.', { why: ['because'] }) });
    expect(dig(session)).toEqual({
      ok: false,
      error: { source: 'rules', code: 'NO', message: 'No.', details: { why: ['because'] } },
    });
  });

  it('throws for a player who does not take part', () => {
    expect(() => start().submit('zoran', { type: 'DIG' })).toThrow(
      expect.objectContaining({ code: 'UNKNOWN_PLAYER' }),
    );
  });
});

describe('a bug in the game', () => {
  it.each<[string, Partial<Game>, string]>([
    [
      'that throws',
      {
        transition: () => {
          throw new Error('Oops');
        },
      },
      'GAME_CODE_FAILED',
    ],
    [
      'that changes the old state',
      {
        transition: (state, _command, { playerId }) => {
          (state.scores as Record<string, number>)[playerId] = 50;
          return accept(state);
        },
      },
      'GAME_CODE_FAILED',
    ],
    [
      'that returns a state which cannot be saved',
      { transition: (state) => accept({ ...state, target: undefined } as unknown as State) },
      'INVALID_GAME_DATA',
    ],
    [
      'that returns an event which cannot be saved',
      { transition: (state) => accept(state, [{ type: 'DUG', playerId: 'ana', found: NaN }]) },
      'INVALID_GAME_DATA',
    ],
  ])('%s leaves the match as it was', (_name, change, code) => {
    let broken = true;
    const session = start({
      transition: (...args) =>
        broken && change.transition ? change.transition(...args) : treasure.transition(...args),
    });
    const before = session.state;
    expect(() => dig(session)).toThrow(expect.objectContaining({ code }));
    expect(session.state).toBe(before);
    expect(session.revision).toBe(0);
    broken = false;
    expect(dig(session)).toEqual(dig(start()));
  });

  it('that fails after the transition leaves the match as it was', () => {
    const session = start({
      getGameResult: ({ scores }) => {
        if (Object.values(scores).some((score) => score > 0)) throw new Error('Oops');
        return null;
      },
    });
    const before = session.state;
    expect(() => dig(session)).toThrow(/"getGameResult" of the game "treasure" failed/);
    expect(session.state).toBe(before);
  });

  it('that submits a command during a command is refused', () => {
    const session: Session = start({
      transition: (state) => {
        session.submit('ana', { type: 'DIG' });
        return accept(state);
      },
    });
    expect(() => dig(session)).toThrow(/must not use the session/);
    expect(session.revision).toBe(0);
  });
});
