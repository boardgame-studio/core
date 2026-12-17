import type { GameInfo, MatchReport } from '@boardgame-studio/studio-protocol';
import { describe, expect, it } from 'vitest';
import { createMatchFile, readMatchFile } from '../src/saves/match-file.js';

const game = { agents: ['Random'] } as unknown as GameInfo;
const saved = { players: ['a', 'b'], options: { target: 3 }, seed: 's' };

describe('the file of a match', () => {
  it('remembers the seats', () => {
    const settings = {
      seats: [
        { name: 'Ana', agent: null },
        { name: 'Robot', agent: 'Random' },
      ],
      options: { target: 3 },
      seed: 's',
    };
    const file = createMatchFile(settings, { saved } as unknown as MatchReport);
    expect(file).toMatchObject(saved);
    expect(readMatchFile(game, JSON.parse(JSON.stringify(file))).settings).toEqual(settings);
  });

  it('can come from another program', () => {
    const { settings } = readMatchFile(game, saved);
    expect(settings.seats).toEqual([
      { name: 'Player 1', agent: null },
      { name: 'Player 2', agent: null },
    ]);
  });

  it('replaces a computer player that is gone', () => {
    const seats = [{ name: 'Robot', agent: 'Clever' }];
    expect(readMatchFile(game, { ...saved, seats }).settings.seats[0]).toEqual({
      name: 'Robot',
      agent: null,
    });
  });

  it('can be anything, because the game page checks it', () => {
    for (const file of [null, 'text', [], { players: 'x' }]) {
      expect(readMatchFile(game, file).settings.seats).toHaveLength(1);
    }
  });
});
