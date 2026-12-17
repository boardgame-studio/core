import { describe, expect, it } from 'vitest';
import { createSession } from '../src/index.js';
import { treasure } from './treasure-game.js';

const setup = { players: ['ana', 'boris', 'ceca'], seed: 'session' };

describe('createSession', () => {
  it('starts a match with the players, the options, and the seed', () => {
    const session = createSession(treasure, { ...setup, options: { target: 7 } });
    expect(session.players).toEqual(setup.players);
    expect(session.status).toBe('active');
    expect(session.result).toBeNull();
    expect(session.activePlayers).toHaveLength(1);
    expect(session.state.target).toBe(7);
  });

  it('gives the same start for the same seed', () => {
    const starts = (seed: string) => createSession(treasure, { ...setup, seed }).activePlayers[0];
    expect(starts('a')).toBe(starts('a'));
    const seeds = Array.from({ length: 30 }, (_item, index) => starts(`seed-${index}`));
    expect(new Set(seeds)).toEqual(new Set(setup.players));
  });

  it('fills in the default options', () => {
    expect(createSession(treasure, setup).state.target).toBe(20);
  });

  it.each([
    [{ players: ['ana'] }, 'INVALID_PLAYERS', '2 to 4 players, but got 1'],
    [{ players: ['ana', 'ana'] }, 'INVALID_PLAYERS', 'different ID'],
    [{ options: { target: 0 } }, 'INVALID_OPTIONS', 'target'],
    [{ options: null }, 'INVALID_OPTIONS', 'expected object'],
  ])('refuses %j', (change, code, message) => {
    expect(() => createSession(treasure, { ...setup, ...change })).toThrow(
      expect.objectContaining({ code, message: expect.stringContaining(message) as string }),
    );
  });
});

describe('reading a session', () => {
  it('shows each player their own view and filters events', () => {
    const session = createSession(treasure, setup);
    expect(session.getPlayerView('ana')).toMatchObject({ score: 0 });
    const events = [
      { type: 'DUG', playerId: 'ana', found: 3 },
      { type: 'GIVEN', from: 'ana', to: 'boris' },
    ] as const;
    expect(session.getPlayerEvents(events, 'ana')).toEqual(events);
    expect(session.getPlayerEvents(events, 'ceca')).toEqual([{ type: 'DUG', playerId: 'ana' }]);
  });

  it('lists actions for an active player only', () => {
    const session = createSession(treasure, setup);
    for (const playerId of session.players) {
      const expected = session.activePlayers.includes(playerId) ? [{ type: 'DIG' }] : [];
      expect(session.getAvailableActions(playerId)).toEqual(expected);
    }
    const silent = { ...treasure };
    delete silent.getAvailableActions;
    const other = createSession(silent, setup);
    expect(other.getAvailableActions(other.activePlayers[0] ?? '')).toEqual([]);
  });

  it('refuses a player who does not take part', () => {
    const session = createSession(treasure, setup);
    const error = expect.objectContaining({ code: 'UNKNOWN_PLAYER' }) as Error;
    expect(() => session.getPlayerView('zoran')).toThrow(error);
    expect(() => session.getAvailableActions('zoran')).toThrow(error);
    expect(() => session.getPlayerEvents([], 'zoran')).toThrow(error);
  });

  it('protects its state, and leaves the given setup open for changes', () => {
    const players = ['ana', 'boris'];
    const session = createSession(treasure, { players, seed: 'x' });
    players.push('ceca');
    expect(session.players).toEqual(['ana', 'boris']);
    expect(() => {
      (session.state.scores as Record<string, number>).ana = 100;
    }).toThrow(TypeError);
    expect(() => (session.players as string[]).push('ceca')).toThrow(TypeError);
  });
});

describe('mistakes in a game', () => {
  const start = (change: Partial<typeof treasure>) => () =>
    createSession({ ...treasure, ...change }, setup);

  it('are reported with the place in the state that cannot be saved', () => {
    const broken = start({
      setup: (context) => ({ ...treasure.setup(context), scores: { ana: NaN } }),
    });
    expect(broken).toThrow(
      expect.objectContaining({
        code: 'INVALID_GAME_DATA',
        message: expect.stringContaining('"state.scores.ana"') as string,
      }),
    );
  });

  it('are reported with the name of the function that failed', () => {
    const cause = new Error('Oops');
    const broken = start({
      getActivePlayers: () => {
        throw cause;
      },
    });
    expect(broken).toThrow(
      expect.objectContaining({
        code: 'GAME_CODE_FAILED',
        message: '"getActivePlayers" of the game "treasure" failed: Oops',
        cause,
      }),
    );
  });

  it('include active players that make no sense', () => {
    expect(start({ getActivePlayers: () => [] })).toThrow(/no active player/);
    expect(start({ getActivePlayers: () => ['zoran'] })).toThrow(/"zoran" does not take part/);
  });
});
