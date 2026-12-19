import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { describe, expect, it } from 'vitest';
import { createOptionForm } from '../src/setup/option-fields.js';
import { listBrowserRenderers } from '../src/setup/renderer-select.js';
import { resizeSeats, restoreSettings } from '../src/setup/settings.js';

const game: GameInfo = {
  id: 'pig',
  version: 1,
  players: { min: 2, max: 4 },
  optionsSchema: null,
  agents: ['Random'],
  renderers: [
    { name: 'Table', kind: 'browser' },
    { name: 'Terminal', kind: 'terminal' },
    { name: 'Cards', kind: 'browser' },
  ],
};

describe('createOptionForm', () => {
  it('finds a simple input for each option', () => {
    const { defaults, fields } = createOptionForm({
      type: 'object',
      properties: {
        target: { type: 'integer', minimum: 1, maximum: 9007199254740991, default: 100 },
        isFast: { type: 'boolean', default: false, description: 'Skips the bids.' },
        mode: { type: 'string', enum: ['short', 'long'] },
        board: {
          title: 'Board',
          oneOf: [
            { type: 'string', const: 'park', title: 'City park' },
            { type: 'string', const: 'attic' },
          ],
        },
      },
    });
    expect(defaults).toEqual({ target: 100, isFast: false });
    const common = { description: null };
    expect(fields).toEqual([
      { name: 'target', label: 'target', ...common, kind: 'number', isInteger: true, min: 1 },
      { name: 'isFast', label: 'isFast', description: 'Skips the bids.', kind: 'switch' },
      {
        name: 'mode',
        label: 'mode',
        ...common,
        kind: 'choice',
        choices: [
          { value: 'short', label: 'short' },
          { value: 'long', label: 'long' },
        ],
      },
      {
        name: 'board',
        label: 'Board',
        ...common,
        kind: 'choice',
        choices: [
          { value: 'park', label: 'City park' },
          { value: 'attic', label: 'attic' },
        ],
      },
    ]);
  });

  it('needs JSON for a list of values that are not texts', () => {
    const properties = { size: { oneOf: [{ const: 1 }, { const: 2 }] } };
    expect(createOptionForm({ type: 'object', properties }).fields).toBeNull();
  });

  it('has no inputs for a game without options', () => {
    expect(createOptionForm({ type: 'object', properties: {} })).toEqual({
      defaults: {},
      fields: [],
    });
  });

  it('needs JSON for anything else', () => {
    expect(createOptionForm(null).fields).toBeNull();
    const properties = { board: { type: 'array', default: [1] } };
    expect(createOptionForm({ type: 'object', properties })).toEqual({
      defaults: { board: [1] },
      fields: null,
    });
  });
});

describe('the settings of a match', () => {
  it('start with one person', () => {
    expect(restoreSettings(game, { target: 100 }, null)).toMatchObject({
      seats: [
        { name: 'Player 1', agent: null },
        { name: 'Player 2', agent: 'Random' },
      ],
      options: { target: 100 },
    });
  });

  it('stay the same next time, as far as the game still has them', () => {
    const last = {
      seats: [
        { name: 'Ana', agent: 'Clever' },
        { name: 'Boris', agent: 'Random' },
        { name: 'Ceca', agent: null },
      ],
      options: { target: 20, old: true },
      seed: 'x',
    };
    const settings = restoreSettings(game, { target: 100 }, JSON.stringify(last));
    expect(settings.seats).toEqual([
      { name: 'Ana', agent: null },
      { name: 'Boris', agent: 'Random' },
      { name: 'Ceca', agent: null },
    ]);
    expect(settings.options).toEqual({ target: 20 });
    expect(settings.seed).not.toBe('x');
    expect(restoreSettings(game, {}, 'not JSON').seats).toHaveLength(2);
  });

  it('keep the first seats when their number changes', () => {
    const seats = [{ name: 'Ana', agent: null }];
    expect(resizeSeats(game, seats, 2).map(({ name }) => name)).toEqual(['Ana', 'Player 2']);
    expect(resizeSeats(game, resizeSeats(game, seats, 2), 1)).toEqual(seats);
  });
});

describe('listBrowserRenderers', () => {
  it('lists the renderers that run in a browser, with the default first', () => {
    expect(listBrowserRenderers(game)).toEqual(['Table', 'Cards']);
  });
});
