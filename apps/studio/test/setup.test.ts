import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { describe, expect, it } from 'vitest';
import { listBrowserRenderers } from '../src/setup/renderer-select.js';
import { resizeSeats, restoreSettings } from '../src/setup/settings.js';

const game: GameInfo = {
  id: 'pig',
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema: null,
  bots: [{ id: 'Random', name: 'Random', description: null }],
  renderers: [
    { name: 'Table', kind: 'browser' },
    { name: 'Terminal', kind: 'terminal' },
    { name: 'Cards', kind: 'browser' },
  ],
};

describe('the settings of a match', () => {
  it('start with one person', () => {
    expect(restoreSettings(game, { target: 100 }, null)).toMatchObject({
      seats: [
        { name: 'Player 1', bot: null },
        { name: 'Player 2', bot: 'Random' },
      ],
      options: { target: 100 },
    });
  });

  it('stay the same next time, as far as the game still has them', () => {
    const last = {
      seats: [
        { name: 'Ana', bot: 'Clever' },
        { name: 'Boris', bot: 'Random' },
        { name: 'Ceca', bot: null },
      ],
      options: { target: 20, old: true },
      seed: 'x',
    };
    const settings = restoreSettings(game, { target: 100 }, JSON.stringify(last));
    expect(settings.seats).toEqual([
      { name: 'Ana', bot: null },
      { name: 'Boris', bot: 'Random' },
      { name: 'Ceca', bot: null },
    ]);
    expect(settings.options).toEqual({ target: 20 });
    expect(settings.seed).not.toBe('x');
    expect(restoreSettings(game, {}, 'not JSON').seats).toHaveLength(2);
  });

  it('keep the first seats when their number changes', () => {
    const seats = [{ name: 'Ana', bot: null }];
    expect(resizeSeats(game, seats, 2).map(({ name }) => name)).toEqual(['Ana', 'Player 2']);
    expect(resizeSeats(game, resizeSeats(game, seats, 2), 1)).toEqual(seats);
  });
});

describe('listBrowserRenderers', () => {
  it('lists the renderers that run in a browser, with the default first', () => {
    expect(listBrowserRenderers(game)).toEqual(['Table', 'Cards']);
  });
});
