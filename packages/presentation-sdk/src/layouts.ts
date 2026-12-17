import { PlatformError, type GridPosition } from '@boardgame-studio/game-sdk';
import type { Point, Rectangle } from '@boardgame-studio/presentation-contract';

/**
 * Translates the places of a game into positions in the world.
 *
 * Rules know only logical places, such as row 2 and column 5. A layout for another kind of board,
 * such as hexes, implements the same interface.
 */
export interface BoardLayout<Place> {
  /** The area that contains all places. It fits into `CameraModel.bounds`. */
  readonly bounds: Rectangle;
  /** Returns the center of a place. Throws a `PlatformError` when the place does not exist. */
  toWorld(place: Place): Point;
}

/** A layout that can also find the place at a position. */
export interface SearchableLayout<Place> extends BoardLayout<Place> {
  /** Returns the place at a position in the world, or `null` when there is none. */
  toPlace(point: Point): Place | null;
}

/** Places the cells of a square grid. The top left corner of the board is at 0, 0. */
export function createSquareLayout({
  rows,
  columns,
  cellSize,
  gap = 0,
}: {
  readonly rows: number;
  readonly columns: number;
  readonly cellSize: number;
  readonly gap?: number;
}): SearchableLayout<GridPosition> {
  const step = cellSize + gap;
  const exists = ({ row, column }: GridPosition) => isIndex(row, rows) && isIndex(column, columns);
  return {
    bounds: { x: 0, y: 0, width: columns * step - gap, height: rows * step - gap },
    toWorld: (place) => {
      if (!exists(place)) {
        throw unknownPlace(`row ${place.row}, column ${place.column}`);
      }
      return { x: place.column * step + cellSize / 2, y: place.row * step + cellSize / 2 };
    },
    toPlace: ({ x, y }) => {
      const place = { row: Math.floor(y / step), column: Math.floor(x / step) };
      const isInGap = x - place.column * step >= cellSize || y - place.row * step >= cellSize;
      return exists(place) && !isInGap ? place : null;
    },
  };
}

/** Places named points that can be anywhere, such as the cities on a map. */
export function createGraphLayout<Name extends string>(
  points: Readonly<Record<Name, Point>>,
  /** The size of each place. A position belongs to the nearest place that is not further away. */
  radius: number,
): SearchableLayout<Name> {
  const free = createFreeformLayout(points, { width: 2 * radius, height: 2 * radius });
  return {
    ...free,
    toPlace: (point) => {
      let nearest: Name | null = null;
      let shortest = radius;
      for (const name of Object.keys(points) as Name[]) {
        const distance = Math.hypot(points[name].x - point.x, points[name].y - point.y);
        if (distance > shortest || (nearest !== null && distance === shortest)) continue;
        nearest = name;
        shortest = distance;
      }
      return nearest;
    },
  };
}

/** Places things anywhere, such as the cards of a trick, each with its own rotation if needed. */
export function createFreeformLayout<Name extends string, Place extends Point = Point>(
  places: Readonly<Record<Name, Place>>,
  /** The size of the largest thing, so that `bounds` contains all of them completely. */
  size: { readonly width: number; readonly height: number },
): BoardLayout<Name> & { toWorld(name: Name): Place } {
  const all = Object.values<Place>(places);
  if (all.length === 0) throw new PlatformError('INVALID_ARGUMENT', 'A layout needs a place.');
  const x = Math.min(...all.map((place) => place.x)) - size.width / 2;
  const y = Math.min(...all.map((place) => place.y)) - size.height / 2;
  return {
    bounds: {
      x,
      y,
      width: Math.max(...all.map((place) => place.x)) + size.width / 2 - x,
      height: Math.max(...all.map((place) => place.y)) + size.height / 2 - y,
    },
    toWorld: (name) => {
      if (!Object.hasOwn(places, name)) throw unknownPlace(`"${name}"`);
      return places[name];
    },
  };
}

function isIndex(value: number, length: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < length;
}

function unknownPlace(place: string): PlatformError {
  return new PlatformError('INVALID_ARGUMENT', `The layout has no place ${place}.`);
}
