import { describe, expect, it } from 'vitest';
import { createGrid, getCell, getLines, isInsideGrid, isJsonValue, setCell } from '../src/index.js';

describe('grids', () => {
  it('store and read cells without changing the original', () => {
    const grid = createGrid<string | null>(2, 3, null);
    const changed = setCell(grid, { row: 1, column: 2 }, 'x');
    expect(getCell(changed, { row: 1, column: 2 })).toBe('x');
    expect(changed.cells).toEqual([null, null, null, null, null, 'x']);
    expect(getCell(grid, { row: 1, column: 2 })).toBeNull();
    expect(isJsonValue(changed)).toBe(true);
  });

  it('refuse positions outside the grid', () => {
    const grid = createGrid(2, 3, 0);
    for (const position of [
      { row: 2, column: 0 },
      { row: 0, column: 3 },
      { row: -1, column: 0 },
      { row: 0.5, column: 0 },
    ]) {
      expect(isInsideGrid(grid, position)).toBe(false);
      expect(() => getCell(grid, position)).toThrow(/outside the grid/);
      expect(() => setCell(grid, position, 1)).toThrow(/outside the grid/);
    }
    expect(() => createGrid(0, 3, 0)).toThrow();
  });

  it('find the eight lines of tic-tac-toe', () => {
    const lines = getLines(createGrid(3, 3, null), 3).map((line) =>
      line.map(({ row, column }) => row * 3 + column),
    );
    expect(lines).toEqual([
      [0, 1, 2],
      [3, 4, 5],
      [6, 7, 8],
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
      [0, 4, 8],
      [2, 4, 6],
    ]);
  });

  it('find the lines of a larger board', () => {
    // Connect Four has 69 winning lines on 6 rows and 7 columns.
    expect(getLines(createGrid(6, 7, null), 4)).toHaveLength(69);
    expect(getLines(createGrid(2, 2, null), 3)).toEqual([]);
    expect(() => getLines(createGrid(2, 2, null), 1)).toThrow();
  });
});
