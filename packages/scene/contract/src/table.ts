import type { MeasureText } from './measure.js';
import type { Color, ContainerNode, ScreenNode, TableCell, TableNode } from './nodes.js';

/** Separates the ID of a node from the IDs of the parts that the platform adds to it. */
export const PART = '~';

const TEXT_COLOR = '#2b2d31';
const HIGHLIGHT = '#fbe9b0';
const HEADER = '#ece7dc';

/**
 * Turns a table into rows of containers, which every renderer can draw. `offset` is the first
 * visible row, when the table has more rows than `maxRows`.
 */
export function expandTable(table: TableNode, measureText: MeasureText, offset = 0): ContainerNode {
  const size = table.size ?? 14;
  const color = table.color ?? TEXT_COLOR;
  const padding = Math.round(size * 0.6);
  const rowHeight = Math.round(size * 2);
  const iconSize = Math.round(size * 1.3);
  const measure = (text: string, bold: boolean) =>
    text === ''
      ? 0
      : measureText({
          kind: 'text',
          id: '',
          text,
          size,
          color,
          weight: bold ? 'bold' : 'normal',
        }).width;
  const cellWidth = (cell: TableCell | undefined, bold: boolean) => {
    const { text = '', icon } = toCell(cell);
    const iconWidth = icon === undefined ? 0 : iconSize + (text === '' ? 0 : 4);
    return iconWidth + measure(text, bold);
  };
  const widths = table.columns.map((column, index) =>
    Math.ceil(
      Math.max(
        column.minWidth ?? 0,
        measure(column.title, true) + 2 * padding,
        ...table.rows.map((row) => cellWidth(row.cells[index], row.bold === true) + 2 * padding),
      ),
    ),
  );
  const alignOf = (index: number) =>
    table.columns[index]?.align ?? (index === 0 ? 'left' : 'right');
  const justify = { left: 'start', center: 'center', right: 'end' } as const;

  const row = (
    id: string,
    cells: readonly (TableCell | undefined)[],
    style: { readonly bold: boolean; readonly fill?: Color },
  ): ContainerNode => ({
    id,
    kind: 'container',
    layout: 'row',
    height: rowHeight,
    ...(style.fill ? { background: { fill: style.fill, radius: 4 } } : {}),
    children: widths.map((width, index): ContainerNode => {
      const { text = '', icon, color: own } = toCell(cells[index]);
      const cellId = `${id}${PART}${String(index)}`;
      const children: ScreenNode[] = [];
      if (icon !== undefined) {
        children.push({
          id: `${cellId}${PART}icon`,
          kind: 'sprite',
          asset: icon,
          width: iconSize,
          height: iconSize,
        });
      }
      if (text !== '') {
        children.push({
          id: `${cellId}${PART}text`,
          kind: 'text',
          text,
          size,
          color: own ?? color,
          ...(style.bold ? { weight: 'bold' as const } : {}),
        });
      }
      return {
        id: cellId,
        kind: 'container',
        layout: 'row',
        width,
        height: rowHeight,
        padding,
        gap: 4,
        justify: justify[alignOf(index)],
        children,
      };
    }),
  });

  const limit = table.maxRows ?? table.rows.length;
  const first = clampOffset(offset, table.rows.length, limit);
  const visible = table.rows.slice(first, first + limit);
  const children: ScreenNode[] = [
    row(
      `${table.id}${PART}head`,
      table.columns.map(({ title }) => title),
      { bold: true, fill: HEADER },
    ),
    ...visible.map((data, index) =>
      row(`${table.id}${PART}row${String(first + index)}`, data.cells, {
        bold: data.bold === true,
        ...(data.highlight ? { fill: HIGHLIGHT } : {}),
      }),
    ),
  ];
  if (table.rows.length > limit) {
    children.push(
      scrollControls(table.id, first, limit, table.rows.length, {
        size,
        color,
        label: `Rows ${String(first + 1)}–${String(first + visible.length)} of ${String(table.rows.length)}`,
      }),
    );
  }
  return {
    id: table.id,
    kind: 'container',
    layout: 'column',
    align: 'start',
    ...(table.x === undefined ? {} : { x: table.x }),
    ...(table.y === undefined ? {} : { y: table.y }),
    ...(table.opacity === undefined ? {} : { opacity: table.opacity }),
    ...(table.visible === undefined ? {} : { visible: table.visible }),
    ...(table.layer === undefined ? {} : { layer: table.layer }),
    ...(table.label === undefined ? {} : { label: table.label }),
    ...(table.interaction === undefined ? {} : { interaction: table.interaction }),
    ...(table.background ? { padding: 4, background: { fill: table.background, radius: 6 } } : {}),
    children,
  };
}

/** Keeps the first visible item inside the list. */
export function clampOffset(offset: number, count: number, visible: number): number {
  return Math.max(0, Math.min(Math.floor(offset), count - Math.max(visible, 1)));
}

/** Buttons that show earlier or later items of a list that is too long. */
export function scrollControls(
  id: string,
  first: number,
  visible: number,
  count: number,
  style: { readonly size: number; readonly color: Color; readonly label: string },
): ContainerNode {
  const button = (part: 'up' | 'down', text: string, label: string, enabled: boolean) => ({
    id: `${id}${PART}${part}`,
    kind: 'button' as const,
    text,
    label,
    interaction: enabled ? { activate: true } : { activate: true, disabled: true },
  });
  return {
    id: `${id}${PART}scroll`,
    kind: 'container',
    layout: 'row',
    gap: 8,
    align: 'center',
    children: [
      button('up', '▲', 'Show earlier', first > 0),
      {
        id: `${id}${PART}position`,
        kind: 'text',
        text: style.label,
        size: Math.round(style.size * 0.85),
        color: style.color,
      },
      button('down', '▼', 'Show later', first + visible < count),
    ],
  };
}

function toCell(cell: TableCell | undefined): Exclude<TableCell, string> {
  if (cell === undefined) return {};
  return typeof cell === 'string' ? { text: cell } : cell;
}
