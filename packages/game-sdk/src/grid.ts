import { invalidArgument } from './errors.js';

/** A rectangular board of square cells. */
export interface Grid<Cell> {
  readonly rows: number;
  readonly columns: number;
  /** The cells from left to right and from top to bottom. */
  readonly cells: readonly Cell[];
}

/** A cell's place. Both numbers start at 0, in the top left corner. */
export interface GridPosition {
  readonly row: number;
  readonly column: number;
}

/** Creates a grid in which every cell has the same content. */
export function createGrid<Cell>(rows: number, columns: number, content: Cell): Grid<Cell> {
  if (![rows, columns].every((size) => Number.isSafeInteger(size) && size >= 1)) {
    throw invalidArgument(`Cannot create a grid of ${rows} by ${columns} cells.`);
  }
  return { rows, columns, cells: Array.from({ length: rows * columns }, () => content) };
}

export function isInsideGrid(grid: Grid<unknown>, { row, column }: GridPosition): boolean {
  return (
    Number.isInteger(row) &&
    Number.isInteger(column) &&
    row >= 0 &&
    column >= 0 &&
    row < grid.rows &&
    column < grid.columns
  );
}

export function getCell<Cell>(grid: Grid<Cell>, position: GridPosition): Cell {
  return grid.cells[indexOf(grid, position)] as Cell;
}

/** Returns a new grid with one changed cell. */
export function setCell<Cell>(grid: Grid<Cell>, position: GridPosition, content: Cell): Grid<Cell> {
  return { ...grid, cells: grid.cells.with(indexOf(grid, position), content) };
}

/** Returns every straight line of the given length: horizontal, vertical, and diagonal. */
export function getLines(grid: Grid<unknown>, length: number): GridPosition[][] {
  if (!Number.isSafeInteger(length) || length < 2) {
    throw invalidArgument(`A line needs at least 2 cells, but got ${length}.`);
  }
  const directions = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ] as const;
  return directions.flatMap(([down, right]) =>
    grid.cells.flatMap((_cell, index) => {
      const start = { row: Math.floor(index / grid.columns), column: index % grid.columns };
      const line = Array.from({ length }, (_item, distance) => ({
        row: start.row + down * distance,
        column: start.column + right * distance,
      }));
      return line.every((position) => isInsideGrid(grid, position)) ? [line] : [];
    }),
  );
}

function indexOf(grid: Grid<unknown>, position: GridPosition): number {
  if (!isInsideGrid(grid, position)) {
    throw invalidArgument(`Row ${position.row}, column ${position.column} is outside the grid.`);
  }
  return position.row * grid.columns + position.column;
}
