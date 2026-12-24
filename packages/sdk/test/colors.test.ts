import { describe, expect, it } from 'vitest';
import { assignColors, parseManifest } from '../src/index.js';

const colors = [
  { id: 'red', name: 'Red', value: '#e53935' },
  { id: 'blue', name: 'Blue', value: '#1e88e5' },
  { id: 'green', name: 'Green', value: '#43a047' },
];
const idsOf = (chosen?: Record<string, string | null>, players = ['ana', 'boris', 'ceca']) =>
  Object.values(assignColors(colors, players, chosen)).map(({ id }) => id);

describe('the colors of the players', () => {
  it('follow the seats when nobody chooses', () => {
    expect(idsOf()).toEqual(['red', 'blue', 'green']);
  });

  it('leave a chosen color to who chose it', () => {
    expect(idsOf({ ceca: 'red', ana: null })).toEqual(['blue', 'green', 'red']);
  });

  it('are none for a game without colors', () => {
    expect(assignColors([], ['ana'], { ana: 'red' })).toEqual({});
  });

  it('are refused when one is taken, unknown or missing', () => {
    expect(() => idsOf({ ana: 'red', boris: 'red' })).toThrow('Two players chose the color "red".');
    expect(() => idsOf({ ana: 'pink' })).toThrow('The game has no color "pink".');
    expect(() => idsOf({}, ['a', 'b', 'c', 'd'])).toThrow('The game has 3 colors for 4 players.');
  });
});

describe('the colors in game.json', () => {
  const parse = (list: unknown, manifestVersion = 4) =>
    parseManifest({
      manifestVersion,
      id: 'pig',
      name: 'Pig',
      description: 'A dice game.',
      platform: '^0.1.0',
      rules: 'core/src/rules/index.ts',
      colors: list,
    });

  it('need an ID of their own and a value', () => {
    expect(parse(colors).ok).toBe(true);
    expect(parse([colors[0], colors[0]])).toMatchObject({
      message: expect.stringContaining('Each color needs its own ID.') as string,
    });
    expect(parse([{ id: 'red', name: 'Red', value: 'red' }]).ok).toBe(false);
    expect(parse([]).ok).toBe(false);
  });

  it('need version 4', () => {
    expect(parse(colors, 3)).toMatchObject({
      message: expect.stringContaining('to use "colors"') as string,
    });
  });
});
