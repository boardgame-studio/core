import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { createFreeformLayout, createGraphLayout, createSquareLayout } from '../src/index.js';

describe('a square layout', () => {
  const layout = createSquareLayout({ rows: 2, columns: 3, cellSize: 100, gap: 10 });

  it('places the centers of the cells', () => {
    expect(layout.bounds).toEqual({ x: 0, y: 0, width: 320, height: 210 });
    expect(layout.toWorld({ row: 0, column: 0 })).toEqual({ x: 50, y: 50 });
    expect(layout.toWorld({ row: 1, column: 2 })).toEqual({ x: 270, y: 160 });
  });

  it.each([
    [0, 0, { row: 0, column: 0 }],
    [99.9, 99.9, { row: 0, column: 0 }],
    [110, 0, { row: 0, column: 1 }],
    [319, 209, { row: 1, column: 2 }],
  ])('finds the cell at %d, %d', (x, y, place) => {
    expect(layout.toPlace({ x, y })).toEqual(place);
  });

  it.each([
    [100, 50],
    [105, 50],
    [50, 109],
    [-0.1, 50],
    [320, 50],
    [50, 210],
  ])('finds nothing in a gap or outside, at %d, %d', (x, y) => {
    expect(layout.toPlace({ x, y })).toBeNull();
  });

  it('refuses cells that do not exist', () => {
    expect(() => layout.toWorld({ row: 2, column: 0 })).toThrow(/no place row 2, column 0/);
    expect(() => layout.toWorld({ row: 0.5, column: 0 })).toThrow(/no place/);
  });

  it('returns every cell to itself', async () => {
    const size = fc.integer({ min: 1, max: 30 });
    await fc.assert(
      fc.property(
        size,
        size,
        fc.integer({ min: 1, max: 500 }),
        fc.integer({ min: 0, max: 50 }),
        fc.nat(),
        (rows, columns, cellSize, gap, cell) => {
          const place = { row: cell % rows, column: cell % columns };
          const grid = createSquareLayout({ rows, columns, cellSize, gap });
          expect(grid.toPlace(grid.toWorld(place))).toEqual(place);
        },
      ),
    );
  });
});

describe('a graph layout', () => {
  const layout = createGraphLayout(
    { harbor: { x: 0, y: 0 }, market: { x: 30, y: 0 }, castle: { x: 0, y: -100 } },
    20,
  );

  it('includes the size of the places in its bounds', () => {
    expect(layout.bounds).toEqual({ x: -20, y: -120, width: 70, height: 140 });
  });

  it('returns every place to itself', () => {
    for (const name of ['harbor', 'market', 'castle'] as const) {
      expect(layout.toPlace(layout.toWorld(name))).toBe(name);
    }
  });

  it('finds the nearest place, up to its edge', () => {
    expect(layout.toPlace({ x: 14, y: 0 })).toBe('harbor');
    expect(layout.toPlace({ x: 16, y: 0 })).toBe('market');
    expect(layout.toPlace({ x: -20, y: 0 })).toBe('harbor');
    expect(layout.toPlace({ x: -20.1, y: 0 })).toBeNull();
    expect(layout.toPlace({ x: 0, y: -50 })).toBeNull();
  });

  it('refuses names that do not exist', () => {
    expect(() => layout.toWorld('toString' as 'harbor')).toThrow(/no place "toString"/);
  });
});

describe('a freeform layout', () => {
  it('keeps what belongs to a place, such as a rotation', () => {
    const layout = createFreeformLayout(
      { left: { x: -50, y: 0, rotation: 90 }, right: { x: 50, y: 10, rotation: -90 } },
      { width: 20, height: 30 },
    );
    expect(layout.toWorld('left')).toEqual({ x: -50, y: 0, rotation: 90 });
    expect(layout.bounds).toEqual({ x: -60, y: -15, width: 120, height: 40 });
  });

  it('needs at least one place', () => {
    expect(() => createFreeformLayout({}, { width: 1, height: 1 })).toThrow(/needs a place/);
  });
});
