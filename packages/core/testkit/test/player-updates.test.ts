import ticTacToe from '@boardgame-studio/core-test-games/marks';
import { randomBot, reject } from '@boardgame-studio/sdk';
import { playMatch } from '@boardgame-studio/runtime-headless';
import { describe, expect, it } from 'vitest';
import { getPlayerUpdates, MatchAssertionError } from '../src/index.js';

async function playSaved(): Promise<unknown> {
  const match = await playMatch(ticTacToe, {
    players: ['ana', 'boris'],
    seed: 'updates',
    bots: () => randomBot,
  });
  return JSON.parse(JSON.stringify(match.save())) as unknown;
}

describe('getPlayerUpdates', () => {
  it('gives the update of one player at every revision of a saved match', async () => {
    const saved = await playSaved();
    const colors = { ana: { id: 'red', name: 'Red', value: '#e53935' } };
    const updates = getPlayerUpdates(ticTacToe, saved, 'ana', { names: { ana: 'Ana' }, colors });
    const [first, second] = updates;
    expect(first).toMatchObject({ type: 'update', playerId: 'ana', revision: 0, events: [] });
    expect(first?.activePlayers).toEqual(['ana']);
    expect(first?.actions.length).toBe(9);
    expect(second?.actions).toEqual([]);
    expect(second?.events.length).toBeGreaterThan(0);
    expect(updates.map(({ revision }) => revision)).toEqual(updates.map((_, index) => index));
    expect(updates.at(-1)?.result).not.toBeNull();
    expect(updates.at(-1)?.names).toEqual({ ana: 'Ana' });
    expect(updates.at(-1)?.colors).toEqual(colors);
  });

  it('refuses a saved match that the game plays differently now', async () => {
    const saved = await playSaved();
    const changed = { ...ticTacToe, transition: () => reject('NO', 'Not today.') };
    expect(() => getPlayerUpdates(changed, saved, 'ana')).toThrow(MatchAssertionError);
    expect(() => getPlayerUpdates(changed, saved, 'ana')).toThrow(/from revision 1/);
  });
});
