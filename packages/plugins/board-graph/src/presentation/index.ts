import type {
  Color,
  InteractionBinding,
  Point,
  WorldNode,
} from '@boardgame-studio/presentation-contract';
import type { BoardGraph } from '../rules/index.js';

export interface BoardStyle {
  /** The radius of a place. The default is 24. */
  readonly radius?: number;
  /** The default is a light gray. */
  readonly placeColor?: Color;
  /** The default is a dark gray. */
  readonly linkColor?: Color;
  /** The width of a link. The default is 6. */
  readonly linkWidth?: number;
  /** The fill of a region. Without it, regions are not drawn. */
  readonly regionColor?: Color;
  /** The ring around a place that a player may choose. The default is a green. */
  readonly choiceColor?: Color;
}

export interface BoardDrawing<Place extends string> {
  /** The ID of the group, and the start of the IDs of its parts. */
  readonly id: string;
  readonly board: BoardGraph<Place>;
  /** The center of each place, from a layout of the presentation SDK or a table. */
  readonly positions: Readonly<Record<Place, Point>>;
  readonly style?: BoardStyle;
  /** Names each place for players who cannot see the board. */
  readonly label?: (place: Place) => string;
  /** Overrides the fill of a place, such as the color of the player who holds it. */
  readonly fill?: (place: Place) => Color | undefined;
  /** The places that a player may choose now. They get a ring and `activate`. */
  readonly choices?: readonly Place[];
  /** The fill of a region, such as the color of the player who surrounds it. */
  readonly regionFill?: (region: string) => Color | undefined;
}

/**
 * Draws regions, links, and places as one group. A place has the ID `${id}-place-${place}`, so a
 * game can find it in an intent with `placeOfNode`.
 */
export function drawBoard<Place extends string>(drawing: BoardDrawing<Place>): WorldNode {
  const { id, board, positions, style = {}, choices = [] } = drawing;
  const label = drawing.label ?? ((place: Place): string => place);
  const radius = style.radius ?? 24;
  const children: WorldNode[] = [];
  for (const region of board.regions ?? []) {
    const fill = drawing.regionFill?.(region.id) ?? style.regionColor;
    if (fill === undefined) continue;
    children.push({
      kind: 'shape',
      id: `${id}-region-${region.id}`,
      form: { type: 'polygon', points: region.border.map((place) => positions[place]) },
      fill,
    });
  }
  for (const [from, to] of board.links) {
    children.push(
      drawLink(`${id}-link-${from}-${to}`, positions[from], positions[to], {
        width: style.linkWidth ?? 6,
        color: style.linkColor ?? '#52606d',
      }),
    );
  }
  for (const place of board.places) {
    const { x, y } = positions[place];
    const isChoice = choices.includes(place);
    const interaction: InteractionBinding | undefined = isChoice ? { activate: true } : undefined;
    children.push({
      kind: 'shape',
      id: placeNodeId(id, place),
      label: label(place),
      x,
      y,
      layer: 1,
      form: { type: 'circle', radius },
      fill: drawing.fill?.(place) ?? style.placeColor ?? '#e4e7eb',
      ...(isChoice ? { stroke: { color: style.choiceColor ?? '#3ebd93', width: 4 } } : {}),
      ...(interaction ? { interaction } : {}),
    });
  }
  return { kind: 'group', id, children };
}

/** The ID of the node of a place. */
export function placeNodeId(boardId: string, place: string): string {
  return `${boardId}-place-${place}`;
}

/** The place of a node that `drawBoard` made, or `null` for another node. */
export function placeOfNode<Place extends string>(
  board: BoardGraph<Place>,
  boardId: string,
  nodeId: string,
): Place | null {
  const prefix = `${boardId}-place-`;
  if (!nodeId.startsWith(prefix)) return null;
  const place = nodeId.slice(prefix.length);
  return (board.places as readonly string[]).includes(place) ? (place as Place) : null;
}

/** A straight line between two points, as a thin polygon. */
function drawLink(
  id: string,
  from: Point,
  to: Point,
  { width, color }: { readonly width: number; readonly color: Color },
): WorldNode {
  const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
  const across = {
    x: ((from.y - to.y) / length) * (width / 2),
    y: ((to.x - from.x) / length) * (width / 2),
  };
  return {
    kind: 'shape',
    id,
    form: {
      type: 'polygon',
      points: [
        { x: from.x + across.x, y: from.y + across.y },
        { x: to.x + across.x, y: to.y + across.y },
        { x: to.x - across.x, y: to.y - across.y },
        { x: from.x - across.x, y: from.y - across.y },
      ],
    },
    fill: color,
  };
}
