import { describe, expect, it } from 'vitest';
import { contains, getOutline } from '../src/scene/outline.js';

const at = (x: number, y: number) => ({ x, y });
const shape = { kind: 'shape', id: 'a' } as const;

describe('the edge of a node', () => {
  it('is a circle or a polygon for these shapes', () => {
    const circle = getOutline({ ...shape, form: { type: 'circle', radius: 10 } }, null);
    expect(circle && [at(7, 7), at(8, 8)].map((point) => contains(circle, point))).toEqual([
      true,
      false,
    ]);
    // The letter L.
    const points = [at(0, 0), at(10, 0), at(10, 20), at(30, 20), at(30, 30), at(0, 30)];
    const letter = getOutline({ ...shape, form: { type: 'polygon', points } }, null);
    expect(
      letter && [at(5, 5), at(20, 25), at(20, 10), at(-1, 5)].map((p) => contains(letter, p)),
    ).toEqual([true, true, false, false]);
  });

  it('is a box around the center for cards and texts', () => {
    const card = getOutline({ kind: 'card', id: 'a', width: 20, height: 40, face: null }, null);
    expect(card && [at(-10, -20), at(11, 0)].map((p) => contains(card, p))).toEqual([true, false]);
    const button = { kind: 'button', id: 'a', text: '' } as const;
    expect(getOutline(button, { width: 8, height: 4 })).toMatchObject({ x: -4, y: -2 });
    expect(getOutline(button, null)).toBeNull();
  });

  it('starts at the corner for a container', () => {
    const container = { kind: 'container', id: 'a', layout: 'row', children: [] } as const;
    expect(getOutline(container, { width: 8, height: 4 })).toMatchObject({ x: 0, y: 0 });
  });
});
