import ticTacToe from '@boardgame-studio/core-test-games/marks';
import { randomAgent, reject } from '@boardgame-studio/sdk';
import { playMatch } from '@boardgame-studio/runtime-headless';
import { describe, expect, it } from 'vitest';
import { getPlayerUpdates, MatchAssertionError } from '../src/index.js';

async function playSaved(): Promise<unknown> {
  const match = await playMatch(ticTacToe, {
    players: ['ana', 'boris'],
    seed: 'updates',
    agents: () => randomAgent,
  });
  return JSON.parse(JSON.stringify(match.save())) as unknown;
}

describe('getPlayerUpdates', () => {
  it('gives the update of one player at every revision of a saved match', async () => {
    const saved = await playSaved();
    const updates = getPlayerUpdates(ticTacToe, saved, 'ana', { names: { ana: 'Ana' } });
    const [first, second] = updates;
    expect(first).toMatchObject({ type: 'update', playerId: 'ana', revision: 0, events: [] });
    expect(first?.activePlayers).toEqual(['ana']);
    expect(first?.actions.length).toBe(9);
    expect(second?.actions).toEqual([]);
    expect(second?.events.length).toBeGreaterThan(0);
    expect(updates.map(({ revision }) => revision)).toEqual(updates.map((_, index) => index));
    expect(updates.at(-1)?.result).not.toBeNull();
    expect(updates.at(-1)?.names).toEqual({ ana: 'Ana' });
  });

  it('refuses a saved match that the game plays differently now', async () => {
    const saved = await playSaved();
    const changed = { ...ticTacToe, transition: () => reject('NO', 'Not today.') };
    expect(() => getPlayerUpdates(changed, saved, 'ana')).toThrow(MatchAssertionError);
    expect(() => getPlayerUpdates(changed, saved, 'ana')).toThrow(/from revision 1/);
  });
});
