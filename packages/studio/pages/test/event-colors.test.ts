import { describe, expect, it } from 'vitest';
import { colorAt, parseColors, wheelPlaceOf, withColor } from '../src/panels/event-colors.js';

describe('the colors of moves', () => {
  it('stay in the storage of the browser, without what is not a color', () => {
    const colors = withColor(new Map(), [3, 5], 'pick-2');
    const text = JSON.stringify(Object.fromEntries(withColor(colors, [5], '#ff1919')));
    expect([...parseColors(text)]).toEqual([
      [3, 'pick-2'],
      [5, '#ff1919'],
    ]);
    expect([...parseColors('{"3":"red;x","a":"pick-1","4":7,"6":"pick-9"}')]).toEqual([]);
    for (const text of [null, '', 'null', '[', '4']) expect(parseColors(text).size).toBe(0);
    expect(withColor(colors, [3, 5], null).size).toBe(0);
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
