import type { GameInfo, MatchReport } from '@boardgame-studio/studio-protocol';
import { describe, expect, it } from 'vitest';
import { createMatchFile, readMatchFile } from '../src/saves/match-file.js';

const game = { bots: [{ id: 'Random' }] } as unknown as GameInfo;
const saved = { players: ['a', 'b'], options: { target: 3 }, seed: 's' };

describe('the file of a match', () => {
  it('remembers the seats', () => {
    const settings = {
      seats: [
        { name: 'Ana', bot: null },
        { name: 'Robot', bot: 'Random' },
      ],
      options: { target: 3 },
      seed: 's',
    };
    const file = createMatchFile(settings, { saved } as unknown as MatchReport);
    expect(file).toMatchObject(saved);
    expect(readMatchFile(game, JSON.parse(JSON.stringify(file))).settings).toEqual(settings);
  });

  it('reads files that say `agent` for `bot`', () => {
    const seats = [
      { name: 'Ana', agent: null },
      { name: 'Robot', agent: 'Random' },
    ];
    expect(readMatchFile(game, { ...saved, seats }).settings.seats).toEqual([
      { name: 'Ana', bot: null },
      { name: 'Robot', bot: 'Random' },
    ]);
  });

  it('can come from another program', () => {
    const { settings } = readMatchFile(game, saved);
    expect(settings.seats).toEqual([
      { name: 'Player 1', bot: null },
      { name: 'Player 2', bot: null },
    ]);
  });

  it('replaces a computer player that is gone', () => {
    const seats = [{ name: 'Robot', bot: 'Clever' }];
    expect(readMatchFile(game, { ...saved, seats }).settings.seats[0]).toEqual({
      name: 'Robot',
      bot: null,
    });
  });

  it('can be anything, because the game page checks it', () => {
    for (const file of [null, 'text', [], { players: 'x' }]) {
      expect(readMatchFile(game, file).settings.seats).toHaveLength(1);
    }
  });
});
