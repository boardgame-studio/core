import type { Rectangle } from './geometry.js';
import type { ScreenModel } from './model.js';
import type { ContainerNode, ScreenNode, ScreenPanel, TableNode } from './nodes.js';
import { expandTable } from './table.js';
import type { MeasureText, Size } from './measure.js';

export type { MeasureText, Size } from './measure.js';

/** The place of each visible node by its ID, from the top left corner of the screen. */
export type ScreenLayout = ReadonlyMap<string, Rectangle>;

/**
 * Tells an adapter whether to arrange the panels for a small screen.
 *
 * A phone is `compact` in both directions.
 */
export function getScreenSize({ width, height }: Size): 'compact' | 'wide' {
  return width < 600 || height < 500 ? 'compact' : 'wide';
}

/** Calculates where each node on the screen belongs. */
export function layoutScreen(
  { panels }: ScreenModel,
  screen: Size,
  measureText: MeasureText,
): ScreenLayout {
  const places = new Map<string, Rectangle>();
  for (const panel of panels) {
    if (panel.visible === false) continue;
    const margin = panel.margin ?? 0;
    const room = { width: screen.width - 2 * margin, height: screen.height - 2 * margin };
    const placed = arrange(panel, room, measureText);
    const { column, row } = ANCHORS[panel.anchor ?? 'top-left'];
    place(
      placed,
      margin + column * (room.width - placed.size.width) + (panel.x ?? 0),
      margin + row * (room.height - placed.size.height) + (panel.y ?? 0),
      places,
    );
  }
  return places;
}

/** How far from the left and from the top, between 0 and 1. */
const ANCHORS: Record<
  NonNullable<ScreenPanel['anchor']>,
  { readonly column: number; readonly row: number }
> = {
  'top-left': { column: 0, row: 0 },
  top: { column: 0.5, row: 0 },
  'top-right': { column: 1, row: 0 },
  left: { column: 0, row: 0.5 },
  center: { column: 0.5, row: 0.5 },
  right: { column: 1, row: 0.5 },
  'bottom-left': { column: 0, row: 1 },
  bottom: { column: 0.5, row: 1 },
  'bottom-right': { column: 1, row: 1 },
};

/** A node with its size, and its children with their distance from its top left corner. */
interface Arranged {
  readonly id: string;
  readonly size: Size;
  readonly children: readonly { readonly item: Arranged; readonly x: number; readonly y: number }[];
}

function place(
  { id, size, children }: Arranged,
  x: number,
  y: number,
  places: Map<string, Rectangle>,
): void {
  places.set(id, { x, y, ...size });
  for (const child of children) place(child.item, x + child.x, y + child.y, places);
}

/** Returns the room that a node of the screen needs, when it has at most `room`. */
export function measureScreenNode(node: ScreenNode, room: Size, measureText: MeasureText): Size {
  return arrange(node, room, measureText).size;
}

function arrange(node: ScreenNode, room: Size, measureText: MeasureText): Arranged {
  if (node.kind === 'container') return arrangeContainer(node, room, measureText);
  if (node.kind === 'table') return arrange(expandTable(node, measureText), room, measureText);
  const { width, height } = getOwnSize(node, measureText);
  const scale = node.scale ?? 1;
  return { id: node.id, size: { width: width * scale, height: height * scale }, children: [] };
}

function getOwnSize(
  node: Exclude<ScreenNode, ContainerNode | TableNode>,
  measureText: MeasureText,
): Size {
  switch (node.kind) {
    case 'sprite':
    case 'card':
      return node;
    case 'text':
      return measureText(node);
    case 'button': {
      if (node.width !== undefined && node.height !== undefined) {
        return { width: node.width, height: node.height };
      }
      const needed = measureText(node);
      return { width: node.width ?? needed.width, height: node.height ?? needed.height };
    }
    case 'shape':
      switch (node.form.type) {
        case 'rectangle':
          return node.form;
        case 'circle':
          return { width: 2 * node.form.radius, height: 2 * node.form.radius };
        case 'polygon': {
          // Its position is the center of the place, so the larger side counts on both sides.
          const reach = (values: readonly number[]) => 2 * Math.max(...values.map(Math.abs));
          return {
            width: reach(node.form.points.map(({ x }) => x)),
            height: reach(node.form.points.map(({ y }) => y)),
          };
        }
      }
  }
}

function arrangeContainer(node: ContainerNode, room: Size, measureText: MeasureText): Arranged {
  const padding = node.padding ?? 0;
  const outer = {
    width: Math.min(node.width ?? Infinity, room.width),
    height: Math.min(node.height ?? Infinity, room.height),
  };
  const inner = { width: outer.width - 2 * padding, height: outer.height - 2 * padding };
  const visible = node.children.filter((child) => child.visible !== false);
  const items = visible.map((child) => arrange(child, inner, measureText));
  const { content, positions } =
    node.layout === 'absolute'
      ? arrangeFreely(visible, items)
      : arrangeInLine(node, visible, items, inner);
  return {
    id: node.id,
    size: {
      width: node.width === undefined ? content.width + 2 * padding : outer.width,
      height: node.height === undefined ? content.height + 2 * padding : outer.height,
    },
    children: items.map((item, index) => ({
      item,
      x: padding + (positions[index]?.x ?? 0),
      y: padding + (positions[index]?.y ?? 0),
    })),
  };
}

interface Arrangement {
  readonly content: Size;
  /** The top left corner of each child. */
  readonly positions: readonly { readonly x: number; readonly y: number }[];
}

function arrangeFreely(nodes: readonly ScreenNode[], items: readonly Arranged[]): Arrangement {
  const positions = nodes.map((node, index) => {
    const { width = 0, height = 0 } = items[index]?.size ?? {};
    // Containers have no center of their own, so their position is the corner.
    const isContainer = node.kind === 'container' || node.kind === 'table';
    return {
      x: (node.x ?? 0) - (isContainer ? 0 : width / 2),
      y: (node.y ?? 0) - (isContainer ? 0 : height / 2),
    };
  });
  const reach = (axis: 'x' | 'y', side: 'width' | 'height') =>
    Math.max(0, ...positions.map((from, index) => from[axis] + (items[index]?.size[side] ?? 0)));
  return { content: { width: reach('x', 'width'), height: reach('y', 'height') }, positions };
}

function arrangeInLine(
  { layout, gap = 0, justify = 'start', align = 'center', overlap, ...node }: ContainerNode,
  nodes: readonly ScreenNode[],
  items: readonly Arranged[],
  inner: Size,
): Arrangement {
  const isRow = layout === 'row';
  const [along, across] = isRow ? (['width', 'height'] as const) : (['height', 'width'] as const);
  const lengths = items.map(({ size }) => size[along]);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const gaps = Math.max(items.length - 1, 0);

  let space = gap;
  const isTooLong = total + gap * gaps > inner[along];
  if (gaps > 0 && overlap && isTooLong) space = (inner[along] - total) / gaps;
  const length = total + space * gaps;
  const free = node[along] === undefined ? 0 : Math.max(0, inner[along] - length);
  if (justify === 'space-between' && gaps > 0) space += free / gaps;

  const breadth = Math.max(0, ...items.map(({ size }) => size[across]));
  const available = node[across] === undefined ? breadth : inner[across];
  let position = justify === 'center' ? free / 2 : justify === 'end' ? free : 0;
  const positions = items.map(({ size }, index) => {
    const rest = available - size[across];
    const aside = align === 'center' ? rest / 2 : align === 'end' ? rest : 0;
    const corner = isRow ? { x: position, y: aside } : { x: aside, y: position };
    position += size[along] + space;
    return {
      x: corner.x + (nodes[index]?.x ?? 0),
      y: corner.y + (nodes[index]?.y ?? 0),
    };
  });
  return {
    content: isRow ? { width: length, height: breadth } : { width: breadth, height: length },
    positions,
  };
}
