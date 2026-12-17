import type { GamePresentationModel } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { findInDirection, findNearest } from '../src/accessibility/navigation.js';
import { describeModel } from '../src/accessibility/outline.js';

const shape = { kind: 'shape', form: { type: 'circle', radius: 5 } } as const;
const model: GamePresentationModel = {
  version: 1,
  revision: 0,
  world: {
    children: [
      { ...shape, id: 'decoration' },
      { ...shape, id: 'mark', label: 'A mark' },
      { ...shape, id: 'hidden', label: 'Hidden', visible: false },
      {
        kind: 'group',
        id: 'store',
        label: '5 seeds',
        children: [{ kind: 'text', id: 'five', text: '5', size: 9, color: '#000000' }],
      },
      { ...shape, id: 'piece', label: 'Piece', interaction: { drag: { targets: ['mark'] } } },
    ],
  },
  screen: {
    panels: [
      {
        kind: 'container',
        id: 'hand',
        label: 'Your hand',
        layout: 'row',
        children: [
          {
            kind: 'button',
            id: 'pass',
            text: 'Pass',
            interaction: { activate: true, disabled: true },
          },
          {
            kind: 'card',
            id: 'card',
            label: 'Ace of spades',
            width: 1,
            height: 1,
            face: null,
            interaction: { select: { selected: true } },
          },
        ],
      },
    ],
  },
};

describe('describeModel', () => {
  it('describes what has a meaning, and the screen first', () => {
    expect(describeModel(model)).toMatchObject([
      {
        role: 'group',
        label: 'Your hand',
        children: [
          { role: 'button', label: 'Pass', isDisabled: true, isSelected: null },
          { role: 'button', label: 'Ace of spades', isDisabled: false, isSelected: true },
        ],
      },
      { role: 'image', label: 'A mark' },
      { role: 'image', label: '5 seeds', children: [] },
      { role: 'button', label: 'Piece', canClick: false, canDrag: true },
    ]);
  });

  it('turns the targets of a carried node into buttons', () => {
    const items = describeModel(model, new Set(['mark']));
    expect(items).toContainEqual(expect.objectContaining({ id: 'mark', role: 'button' }));
  });
});

describe('the arrow keys', () => {
  /** Nine cells with a size of 10, named from 0 to 8. */
  const places = new Map(
    Array.from({ length: 9 }, (_item, cell) => [
      `${cell}`,
      { x: (cell % 3) * 20, y: Math.floor(cell / 3) * 20, width: 10, height: 10 },
    ]),
  );
  const move = (key: string, from: string, without: readonly string[] = []) => {
    const rest = new Map([...places].filter(([id]) => !without.includes(id)));
    return findInDirection(key, places.get(from) ?? { x: 0, y: 0, width: 0, height: 0 }, rest);
  };

  it('move to the neighbor', () => {
    expect(
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].map((key) => move(key, '4')),
    ).toEqual(['3', '5', '1', '7']);
    expect(move('ArrowLeft', '3')).toBeNull();
    expect(move('Enter', '4')).toBeNull();
  });

  it('jump over places that cannot be used', () => {
    expect(move('ArrowRight', '3', ['4'])).toBe('5');
    expect(move('ArrowRight', '3', ['4', '5'])).toMatch(/^[18]$/);
  });

  it('continue close to a place that is gone', () => {
    expect(findNearest({ x: 24, y: 26 }, places)).toBe('4');
    expect(findNearest({ x: 0, y: 0 }, new Map())).toBeNull();
  });
});
