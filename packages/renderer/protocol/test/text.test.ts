import { describe, expect, it } from 'vitest';
import { describeTurn } from '../src/index.js';

const names = { ana: 'Ana', boris: 'Boris', ceca: 'Ceca' };
const base = { playerId: 'ana', activePlayers: [], result: null, names };

describe('describeTurn', () => {
  it('says whose turn it is', () => {
    expect(describeTurn({ ...base, activePlayers: ['ana'] })).toBe('Your turn.');
    expect(describeTurn({ ...base, activePlayers: ['boris'] })).toBe('Boris plays.');
    expect(describeTurn({ ...base, activePlayers: ['boris', 'ceca'] })).toBe(
      'Boris and Ceca play.',
    );
    expect(describeTurn(base)).toBe('');
  });

  it('says how the match ended', () => {
    expect(describeTurn({ ...base, result: { winners: [] } })).toBe('A draw.');
    expect(describeTurn({ ...base, result: { winners: ['ana'] } })).toBe('You win!');
    expect(describeTurn({ ...base, result: { winners: ['boris'] } })).toBe('Boris wins.');
    expect(describeTurn({ ...base, result: { winners: ['boris', 'ceca'] } })).toBe(
      'Boris and Ceca win.',
    );
    expect(describeTurn({ ...base, result: { winners: ['ana', 'boris'] } })).toBe(
      'You and Boris win.',
    );
  });

  it('uses the ID of a player without a name', () => {
    expect(describeTurn({ ...base, activePlayers: ['zoran'] })).toBe('zoran plays.');
  });
});
