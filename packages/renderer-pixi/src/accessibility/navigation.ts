import type { Point, Rectangle } from '@boardgame-studio/presentation-contract';

const DIRECTIONS: Readonly<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Finds the next place in the direction of an arrow key, or `null` when there is none. */
export function findInDirection(
  key: string,
  from: Rectangle,
  places: ReadonlyMap<string, Rectangle>,
): string | null {
  const direction = DIRECTIONS[key];
  if (!direction) return null;
  const start = getCenter(from);
  return findBest(places, (place) => {
    const { x, y } = getCenter(place);
    const [right, down] = [x - start.x, y - start.y];
    const along = right * direction.x + down * direction.y;
    const aside = Math.abs(right * direction.y) + Math.abs(down * direction.x);
    // A place that is more to the side than ahead belongs to another arrow key.
    return along > 1 && aside <= along * 1.5 ? along + 2 * aside : null;
  });
}

/** Finds the place that is closest to a point. */
export function findNearest(
  { x, y }: Point,
  places: ReadonlyMap<string, Rectangle>,
): string | null {
  return findBest(places, (place) => {
    const center = getCenter(place);
    return Math.hypot(center.x - x, center.y - y);
  });
}

export function getCenter({ x, y, width, height }: Rectangle): Point {
  return { x: x + width / 2, y: y + height / 2 };
}

/** Returns the place with the lowest cost. A cost of `null` excludes a place. */
function findBest(
  places: ReadonlyMap<string, Rectangle>,
  getCost: (place: Rectangle) => number | null,
): string | null {
  let best: { readonly id: string; readonly cost: number } | null = null;
  for (const [id, place] of places) {
    const cost = getCost(place);
    if (cost !== null && (!best || cost < best.cost)) best = { id, cost };
  }
  return best?.id ?? null;
}
