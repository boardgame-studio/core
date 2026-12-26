import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { describe, expect, it } from 'vitest';
import { listBrowserRenderers } from '../src/setup/renderer-select.js';
import { readMatchFile } from '../src/saves/match-file.js';
import {
  chooseColor,
  chooseCompany,
  createTutorialSettings,
  readCompany,
  resizeSeats,
  restoreSettings,
} from '../src/setup/settings.js';

const game: GameInfo = {
  id: 'pig',
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema: null,
  colors: [
    { id: 'red', name: 'Red', value: '#e53935' },
    { id: 'blue', name: 'Blue', value: '#1e88e5' },
    { id: 'green', name: 'Green', value: '#43a047' },
    { id: 'yellow', name: 'Yellow', value: '#fdd835' },
  ],
  bots: [{ id: 'Random', name: 'Random', description: null }],
  tutorial: null,
  renderers: [
    { name: 'Table', kind: 'browser' },
    { name: 'Terminal', kind: 'terminal' },
    { name: 'Cards', kind: 'browser' },
  ],
};

describe('the tutorial', () => {
  const taught: GameInfo = { ...game, tutorial: { players: 3, bot: 'Random' } };

  it('seats the learner first, and bots beside them', () => {
    expect(createTutorialSettings(game)).toBeNull();
    expect(createTutorialSettings(taught)).toMatchObject({
      seats: [{ bot: null }, { bot: 'Random' }, { bot: 'Random' }],
      tutorial: true,
    });
  });

  it('knows a saved tutorial again', () => {
    const file = (id: string) => ({ game: { id, version: 1 }, players: ['a'], seed: 's' });
    expect(readMatchFile(taught, file('pig-tutorial')).settings.tutorial).toBe(true);
    expect(readMatchFile(taught, file('pig')).settings).not.toHaveProperty('tutorial');
  });
});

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

  it('keep the chosen colors, except one that the game no longer has', () => {
    const { seats } = restoreSettings(game, {}, null);
    const chosen = chooseColor(chooseColor(seats, 0, 'blue'), 1, 'pink');
    expect(chooseColor(chosen, 0, null)[0]).not.toHaveProperty('color');
    const last = JSON.stringify({ seats: chosen, options: {}, seed: 'x' });
    const restored = restoreSettings(game, {}, last).seats;
    expect(restored[0]?.color).toBe('blue');
    expect(restored[1]).not.toHaveProperty('color');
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

describe('the company of the designer', () => {
  const botsOf = (seats: readonly { readonly bot: string | null }[]) => seats.map(({ bot }) => bot);
  const { seats } = restoreSettings(game, {}, null);

  it('are bots, or the designer in every seat', () => {
    expect(readCompany(seats)).toBe('bots');
    const alone = chooseCompany(game, seats, 'yourself');
    expect(botsOf(alone)).toEqual([null, null]);
    expect(readCompany(alone)).toBe('yourself');
    expect(botsOf(chooseCompany(game, alone, 'bots'))).toEqual([null, 'Random']);
  });

  it('needs a second seat, and nobody in a game for one without bots', () => {
    const solo: GameInfo = { ...game, players: { min: 1, max: 4 }, bots: [] };
    const one = resizeSeats(solo, [], 1);
    expect(readCompany(one)).toBe('bots');
    const two = chooseCompany(solo, one, 'yourself');
    expect(two).toHaveLength(2);
    expect(chooseCompany(solo, two, 'bots')).toHaveLength(1);
  });
});

describe('listBrowserRenderers', () => {
  it('lists the renderers that run in a browser, with the default first', () => {
    expect(listBrowserRenderers(game)).toEqual(['Table', 'Cards']);
  });
});
