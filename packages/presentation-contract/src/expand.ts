import { getScreenSize, measureScreenNode, type MeasureText, type Size } from './layout.js';
import type { GamePresentationModel } from './model.js';
import type { OverlayNode, ScreenNode, ScreenPanel, TextNode } from './nodes.js';
import { clampOffset, expandTable, PART, scrollControls } from './table.js';

/** The first visible row of a table, or the first visible child of an overlay, by its ID. */
export type ScrollPositions = ReadonlyMap<string, number>;

const PANEL_FILL = '#fbfaf6';
const PANEL_STROKE = '#cfc8b8';
const TITLE_COLOR = '#2b2d31';
const OVERLAY_LAYER = 1000;

/**
 * Returns the same picture with only the basic nodes: tables become rows of containers, and
 * overlays become panels with a title, a close button and buttons that scroll them.
 *
 * A renderer draws the result. The parts that it adds have IDs with `~`, and `findOverlayPart`
 * tells what they do.
 */
export function expandModel(
  model: GamePresentationModel,
  screen: Size,
  measureText: MeasureText,
  scroll: ScrollPositions = new Map(),
): GamePresentationModel {
  const expand = (node: ScreenNode): ScreenNode => {
    if (node.kind === 'table') return expandTable(node, measureText, scroll.get(node.id) ?? 0);
    if (node.kind === 'container') return { ...node, children: node.children.map(expand) };
    return node;
  };
  const panels = model.screen.panels.map((panel): ScreenPanel => ({
    ...panel,
    children: panel.children.map(expand),
  }));
  const overlays = (model.screen.overlays ?? []).flatMap((overlay) =>
    expandOverlay(
      { ...overlay, children: overlay.children.map(expand) },
      screen,
      measureText,
      scroll.get(overlay.id) ?? 0,
    ),
  );
  return { ...model, screen: { panels: [...panels, ...overlays] } };
}

/** What a part added by `expandModel` does, or `null` for a node of the game. */
export function findOverlayPart(
  id: string,
): { readonly owner: string; readonly action: 'dismiss' | 'up' | 'down' } | null {
  const index = id.lastIndexOf(PART);
  if (index < 0) return null;
  const owner = id.slice(0, index);
  const part = id.slice(index + 1);
  if (part === 'close' || part === 'backdrop') return { owner, action: 'dismiss' };
  if (part === 'up' || part === 'down') return { owner, action: part };
  return null;
}

function expandOverlay(
  overlay: OverlayNode,
  screen: Size,
  measureText: MeasureText,
  offset: number,
): ScreenPanel[] {
  const compact = getScreenSize(screen) === 'compact';
  const padding = compact ? 12 : 16;
  const gap = overlay.gap ?? 12;
  const dismissible = overlay.dismissible !== false;
  const isDialog = overlay.style === 'dialog';
  const side = overlay.side ?? 'right';
  const margin = isDialog ? 12 : 0;

  const room = {
    width: Math.max(1, screen.width - 2 * margin),
    height: Math.max(1, screen.height - 2 * margin),
  };
  const titleNode: TextNode = {
    id: `${overlay.id}${PART}title`,
    kind: 'text',
    text: overlay.title,
    size: compact ? 16 : 18,
    weight: 'bold',
    color: TITLE_COLOR,
  };
  const close = {
    id: `${overlay.id}${PART}close`,
    kind: 'button' as const,
    text: '×',
    label: 'Close',
    interaction: { activate: true },
  };
  const titleSize = measureText(titleNode);
  const closeSize = measureText(close);
  const titleHeight = Math.max(titleSize.height, closeSize.height);

  const fixedWidth = overlay.width ?? (!isDialog && side === 'bottom' ? screen.width : undefined);
  const contentRoom = {
    width: Math.min(fixedWidth ?? room.width, room.width) - 2 * padding,
    height: Infinity,
  };
  const sizes = overlay.children
    .filter((child) => child.visible !== false)
    .map((child) => measureScreenNode(child, contentRoom, measureText));
  const visibleChildren = overlay.children.filter((child) => child.visible !== false);
  const naturalWidth =
    Math.max(
      titleSize.width + gap + (dismissible ? closeSize.width : 0),
      ...sizes.map(({ width }) => width),
    ) +
    2 * padding;
  const width = Math.min(fixedWidth ?? naturalWidth, room.width);

  const sum = (items: readonly Size[]) =>
    items.reduce((total, { height }) => total + height, 0) + gap * Math.max(items.length - 1, 0);
  const naturalHeight = 2 * padding + titleHeight + (sizes.length > 0 ? gap + sum(sizes) : 0);
  const isFullHeight = !isDialog && side !== 'bottom';
  const maxHeight = Math.min(overlay.height ?? room.height, room.height);
  const height = isFullHeight ? room.height : Math.min(naturalHeight, maxHeight);

  // Content that does not fit shows some children, and buttons for the others.
  let body: readonly ScreenNode[] = visibleChildren;
  const available = height - 2 * padding - titleHeight - gap;
  if (sum(sizes) > available && visibleChildren.length > 0) {
    const controlsHeight = closeSize.height + gap;
    const first = clampOffset(offset, visibleChildren.length, 1);
    let count = 0;
    let used = 0;
    for (const size of sizes.slice(first)) {
      const next = used + (count > 0 ? gap : 0) + size.height;
      if (count > 0 && next > available - controlsHeight) break;
      used = next;
      count++;
    }
    body = [
      ...visibleChildren.slice(first, first + count),
      scrollControls(overlay.id, first, count, visibleChildren.length, {
        size: 13,
        color: TITLE_COLOR,
        label: `${String(first + 1)}–${String(first + count)} of ${String(visibleChildren.length)}`,
      }),
    ];
  }

  const anchor = isDialog ? 'center' : side;
  const panel: ScreenPanel = {
    id: overlay.id,
    kind: 'container',
    layout: 'column',
    align: 'start',
    anchor,
    margin,
    layer: OVERLAY_LAYER,
    width,
    height,
    padding,
    gap,
    label: overlay.title,
    background: {
      fill: PANEL_FILL,
      stroke: { color: PANEL_STROKE, width: 1 },
      radius: isDialog ? 12 : 0,
    },
    children: [
      {
        id: `${overlay.id}${PART}header`,
        kind: 'container',
        layout: 'row',
        width: width - 2 * padding,
        justify: 'space-between',
        children: dismissible ? [titleNode, close] : [titleNode],
      },
      ...body,
    ],
  };
  if (!isDialog) return [panel];
  const backdrop: ScreenPanel = {
    id: `${overlay.id}${PART}backdrop`,
    kind: 'container',
    layout: 'absolute',
    layer: OVERLAY_LAYER,
    width: screen.width,
    height: screen.height,
    opacity: 0.45,
    background: { fill: '#000000' },
    children: [],
    ...(dismissible ? { label: 'Close', interaction: { activate: true } } : {}),
  };
  return [backdrop, panel];
}
