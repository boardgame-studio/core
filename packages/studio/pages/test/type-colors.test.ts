import { describe, expect, it } from 'vitest';
import type { TimelineEntry } from '../src/panels/timeline.js';
import {
  bandsOf,
  colorAt,
  colorMoves,
  parseColors,
  styleOf,
  wheelPlaceOf,
  withColor,
} from '../src/panels/type-colors.js';

const entry = (revision: number, command: unknown, ...events: unknown[]) =>
  ({
    ...{ revision, player: 'a', title: '', command, isUndone: false },
    events: events.map((value) => ({ value, all: null, partly: [] })),
  }) satisfies TimelineEntry;

describe('the colors of types', () => {
  it('stay in the storage of the browser, without what is not a color', () => {
    const colors = withColor(new Map([['PLAY', 'pick-2']]), 'PASS', '#ff1919');
    expect(parseColors(JSON.stringify(Object.fromEntries(colors)))).toEqual(colors);
    expect([...parseColors('{"A":"red;x","B":7,"C":"pick-9"}')]).toEqual([]);
    for (const text of [null, '', 'null', '[', '4', '["pick-1"]']) {
      expect(parseColors(text).size).toBe(0);
    }
    expect([...withColor(colors, 'PLAY', null).keys()]).toEqual(['PASS']);
  });

  it('count for each move with the type, as its command or an event', () => {
    const entries = [
      entry(1, { type: 'PLAY' }, { type: 'PLAYED' }, { type: 'PLAYED' }, 'odd'),
      entry(2, { type: 'PASS' }, { type: 'PLAYED' }),
      entry(3, null, { type: 'ENDED' }),
    ];
    const colors = new Map([
      ['PLAYED', 'pick-1'],
      ['PLAY', 'pick-2'],
    ]);
    expect([...colorMoves(entries, colors)]).toEqual([
      [1, ['pick-2', 'pick-1']],
      [2, ['pick-1']],
    ]);
    expect([...colorMoves(entries, new Map([...colors, ['PLAY', 'pick-1']]))][0]).toEqual([
      1,
      ['pick-1'],
    ]);
  });

  it('share the bar of a move, with the player in the middle', () => {
    expect(styleOf('red', ['pick-1'])).toEqual({
      '--mover': 'red',
      '--types': 'var(--pick-1) 0% 40%, var(--mover, transparent) 40% 60%, var(--pick-1) 60% 100%',
    });
    expect(styleOf('red', ['pick-1', '#ff1919'])).toEqual({
      '--mover': 'red',
      '--types': 'var(--pick-1) 0% 40%, var(--mover, transparent) 40% 60%, #ff1919 60% 100%',
    });
    expect(styleOf('red')).toEqual({ '--mover': 'red' });
    const thirds = bandsOf(['pick-1', 'pick-2', 'pick-3']);
    expect(thirds.map(({ color }) => color)).toEqual(['pick-1', 'pick-2', 'pick-2', 'pick-3']);
  });

  it('come from a wheel, with white in the middle', () => {
    expect([0, 60, 120, 180, 240, 300].map((hue) => colorAt({ hue, strength: 1 }))).toEqual([
      '#ff1919',
      '#ffff19',
      '#19ff19',
      '#19ffff',
      '#1919ff',
      '#ff19ff',
    ]);
    expect(colorAt({ hue: 200, strength: 0 })).toBe('#ffffff');
    for (const hue of [10, 100, 215, 340]) {
      const place = wheelPlaceOf(colorAt({ hue, strength: 0.6 }));
      expect(place?.hue).toBeCloseTo(hue, -0.5);
      expect(place?.strength).toBeCloseTo(0.6, 1);
    }
    expect(wheelPlaceOf('pick-1')).toBeNull();
  });
});
