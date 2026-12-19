/**
 * A board made of places and links between them, as plain JSON data. Regions are areas that a ring
 * of places surrounds, such as a field between bases.
 */
export interface BoardGraph<Place extends string = string> {
  readonly places: readonly Place[];
  /** Each link joins two places, in both directions. */
  readonly links: readonly (readonly [Place, Place])[];
  readonly regions?: readonly BoardRegion<Place>[];
}

export interface BoardRegion<Place extends string = string> {
  readonly id: string;
  /** The places around the region. A player who holds all of them surrounds it. */
  readonly border: readonly Place[];
}

/** Says whether a player may use a place, for example because they hold it. */
export type PlaceTest<Place extends string> = (place: Place) => boolean;

/** Places in a row, each linked to the next one, such as fronts side by side. */
export function createLine<Place extends string>(places: readonly Place[]): BoardGraph<Place> {
  return {
    places,
    links: places.slice(1).flatMap((place, index) => {
      const previous = places[index];
      return previous === undefined ? [] : [[previous, place] as const];
    }),
  };
}

/** Returns one message for each mistake in a board. A correct board has none. */
export function findBoardProblems<Place extends string>(board: BoardGraph<Place>): string[] {
  const problems: string[] = [];
  const known = new Set<string>();
  for (const place of board.places) {
    if (known.has(place)) problems.push(`The place "${place}" is listed twice.`);
    known.add(place);
  }
  const seen = new Set<string>();
  for (const [from, to] of board.links) {
    for (const end of [from, to]) {
      if (!known.has(end)) problems.push(`A link uses "${end}", which is not a place.`);
    }
    if (from === to) problems.push(`"${from}" is linked to itself.`);
    const key = [from, to].sort().join('\n');
    if (seen.has(key)) problems.push(`"${from}" and "${to}" are linked twice.`);
    seen.add(key);
  }
  const regions = new Set<string>();
  for (const { id, border } of board.regions ?? []) {
    if (regions.has(id)) problems.push(`The region "${id}" is listed twice.`);
    regions.add(id);
    if (border.length < 3) problems.push(`The region "${id}" needs at least three places.`);
    for (const place of border) {
      if (!known.has(place))
        problems.push(`The region "${id}" uses "${place}", which is not a place.`);
    }
    // The border is a closed ring: each place is linked to the next, and the last to the first.
    border.forEach((place, index) => {
      const next = border[(index + 1) % border.length];
      if (next === undefined) return;
      if (known.has(place) && known.has(next) && !areAdjacent(board, place, next)) {
        problems.push(`The region "${id}" is not closed between "${place}" and "${next}".`);
      }
    });
  }
  return problems;
}

const adjacency = new WeakMap<BoardGraph, ReadonlyMap<string, readonly string[]>>();

/** The places linked to a place, in the order of the board's places. */
export function getNeighbors<Place extends string>(
  board: BoardGraph<Place>,
  place: Place,
): readonly Place[] {
  let map = adjacency.get(board);
  if (!map) {
    const lists = new Map<string, Set<string>>(board.places.map((item) => [item, new Set()]));
    for (const [from, to] of board.links) {
      lists.get(from)?.add(to);
      lists.get(to)?.add(from);
    }
    const order = new Map<string, number>(board.places.map((item, index) => [item, index]));
    map = new Map(
      [...lists].map(([item, set]) => [
        item,
        [...set].sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0)),
      ]),
    );
    adjacency.set(board, map);
  }
  return (map.get(place) ?? []) as readonly Place[];
}

export function areAdjacent<Place extends string>(
  board: BoardGraph<Place>,
  a: Place,
  b: Place,
): boolean {
  return getNeighbors(board, a).includes(b);
}

/**
 * Returns every place that the starts reach through places that pass the test. The starts count
 * even when they do not pass it themselves, such as a player's headquarters.
 */
export function findReachable<Place extends string>(
  board: BoardGraph<Place>,
  starts: readonly Place[],
  passes: PlaceTest<Place>,
): Set<Place> {
  const reached = new Set<Place>(starts);
  const queue = [...starts];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    for (const neighbor of getNeighbors(board, next)) {
      if (reached.has(neighbor) || !passes(neighbor)) continue;
      reached.add(neighbor);
      queue.push(neighbor);
    }
  }
  return reached;
}

/**
 * Says whether a place touches the area that the starts reach, such as a free base next to the
 * bases that connect to a player's headquarters.
 */
export function isConnected<Place extends string>(
  board: BoardGraph<Place>,
  place: Place,
  starts: readonly Place[],
  passes: PlaceTest<Place>,
): boolean {
  if (starts.includes(place)) return true;
  const reached = findReachable(board, starts, passes);
  return reached.has(place) || getNeighbors(board, place).some((neighbor) => reached.has(neighbor));
}

/** The regions whose border places all pass the test, in the order of the board. */
export function findSurroundedRegions<Place extends string>(
  board: BoardGraph<Place>,
  holds: PlaceTest<Place>,
): string[] {
  return (board.regions ?? []).filter(({ border }) => border.every(holds)).map(({ id }) => id);
}

/**
 * The shortest way from one place to another, both included, through places that pass the test.
 * Returns `null` when there is none. Among equal ways, it prefers places earlier on the board.
 */
export function findPath<Place extends string>(
  board: BoardGraph<Place>,
  from: Place,
  to: Place,
  passes: PlaceTest<Place> = () => true,
): Place[] | null {
  const previous = new Map<Place, Place | null>([[from, null]]);
  const queue = [from];
  for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
    if (next === to) {
      const path: Place[] = [];
      for (let step: Place | null | undefined = to; step; step = previous.get(step)) {
        path.unshift(step);
      }
      return path;
    }
    for (const neighbor of getNeighbors(board, next)) {
      if (previous.has(neighbor) || (neighbor !== to && !passes(neighbor))) continue;
      previous.set(neighbor, next);
      queue.push(neighbor);
    }
  }
  return null;
}

/** The number of links on the shortest way, or `null` when there is none. */
export function getDistance<Place extends string>(
  board: BoardGraph<Place>,
  from: Place,
  to: Place,
  passes?: PlaceTest<Place>,
): number | null {
  const path = findPath(board, from, to, passes);
  return path && path.length - 1;
}
