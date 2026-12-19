import { describe, expect, it } from 'vitest';
import {
  expandModel,
  findModelProblems,
  findNode,
  findOverlayPart,
  isIntentOffered,
  layoutScreen,
  listOfferedIntents,
  walkNodes,
  type GamePresentationModel,
  type MeasureText,
  type OverlayNode,
  type ScreenNode,
  type TableNode,
} from '../src/index.js';

/** Every letter is 10 wide. */
const measureText: MeasureText = (node) => ({
  width: node.text.length * 10,
  height: node.kind === 'text' ? node.size : 30,
});
const wide = { width: 1280, height: 720 };

const table: TableNode = {
  id: 'scores',
  kind: 'table',
  columns: [{ title: 'Player' }, { title: 'Points' }],
  rows: [
    { cells: ['Ana', '12'], highlight: true },
    { cells: ['Boris', { text: '7', icon: 'coin' }] },
    { cells: ['Total', '19'], bold: true },
  ],
};

const button = (id: string): ScreenNode => ({
  id,
  kind: 'button',
  text: id,
  interaction: { activate: true },
});

function model(
  overlays: OverlayNode[] = [],
  panelChildren: ScreenNode[] = [],
): GamePresentationModel {
  return {
    version: 1,
    revision: 0,
    world: {
      children: [
        {
          id: 'cell',
          kind: 'text',
          text: 'x',
          size: 10,
          color: '#000000',
          interaction: { activate: true },
        },
      ],
    },
    screen: {
      panels: [{ id: 'panel', kind: 'container', layout: 'row', children: panelChildren }],
      overlays,
    },
  };
}

const drawer = (children: ScreenNode[], extra: Partial<OverlayNode> = {}): OverlayNode => ({
  id: 'results',
  kind: 'overlay',
  style: 'drawer',
  title: 'Results',
  children,
  ...extra,
});

describe('tables', () => {
  it('are valid in a model', () => {
    expect(findModelProblems(model([], [table]))).toEqual([]);
  });

  it('become a header and one row of cells for each row, with equal column widths', () => {
    const expanded = expandModel(model([], [table]), wide, measureText);
    const places = layoutScreen(expanded.screen, wide, measureText);
    const header = places.get('scores~head~1');
    const row = places.get('scores~row1~1');
    expect(header?.width).toBe(row?.width);
    expect(header?.x).toBe(row?.x);
    expect(findNode(expanded, 'scores~row1~1~icon')).toMatchObject({
      kind: 'sprite',
      asset: 'coin',
    });
    expect(findNode(expanded, 'scores~row0')).toMatchObject({ background: { fill: '#fbe9b0' } });
    expect(findNode(expanded, 'scores~row2~0~text')).toMatchObject({ weight: 'bold' });
  });

  it('show only maxRows rows, with buttons that scroll them', () => {
    const long: TableNode = { ...table, maxRows: 2 };
    const first = expandModel(model([], [long]), wide, measureText);
    expect(findNode(first, 'scores~row0')).not.toBeNull();
    expect(findNode(first, 'scores~row2')).toBeNull();
    expect(findNode(first, 'scores~up')).toMatchObject({ interaction: { disabled: true } });
    const later = expandModel(model([], [long]), wide, measureText, new Map([['scores', 5]]));
    expect(findNode(later, 'scores~row0')).toBeNull();
    expect(findNode(later, 'scores~row2')).not.toBeNull();
    expect(findNode(later, 'scores~down')).toMatchObject({ interaction: { disabled: true } });
  });

  it('are measured by the layout without expanding them first', () => {
    const places = layoutScreen(model([], [table]).screen, wide, measureText);
    expect(places.get('scores')?.width).toBeGreaterThan(0);
  });
});

describe('overlays', () => {
  it('are valid in a model', () => {
    expect(findModelProblems(model([drawer([table])]))).toEqual([]);
  });

  it('refuse IDs with "~", which the platform uses', () => {
    expect(findModelProblems(model([], [button('a~b')]))).toHaveLength(1);
  });

  it('become a panel with a title and a close button', () => {
    const expanded = expandModel(model([drawer([table])]), wide, measureText);
    expect(findNode(expanded, 'results~title')).toMatchObject({ text: 'Results' });
    expect(findNode(expanded, 'results~close')).toMatchObject({ interaction: { activate: true } });
    expect(findNode(expanded, 'scores~row0')).not.toBeNull();
    const places = layoutScreen(expanded.screen, wide, measureText);
    const panel = places.get('results');
    expect(panel?.height).toBe(wide.height);
    expect((panel?.x ?? 0) + (panel?.width ?? 0)).toBe(wide.width);
  });

  it('are a dialog in the middle with a backdrop that closes it', () => {
    const dialog = drawer([button('confirm')], { style: 'dialog' });
    const expanded = expandModel(model([dialog]), wide, measureText);
    const places = layoutScreen(expanded.screen, wide, measureText);
    const panel = places.get('results');
    expect(Math.round((panel?.x ?? 0) + (panel?.width ?? 0) / 2)).toBe(wide.width / 2);
    expect(places.get('results~backdrop')).toMatchObject(wide);
    expect(findOverlayPart('results~backdrop')).toEqual({ owner: 'results', action: 'dismiss' });
    expect(findOverlayPart('results~close')).toEqual({ owner: 'results', action: 'dismiss' });
    expect(findOverlayPart('scores~down')).toEqual({ owner: 'scores', action: 'down' });
    expect(findOverlayPart('cell')).toBeNull();
  });

  it('show buttons that scroll content that does not fit', () => {
    const many = Array.from({ length: 30 }, (_item, index) => button(`b${String(index)}`));
    const phone = { width: 390, height: 400 };
    const expanded = expandModel(model([drawer(many)]), phone, measureText);
    expect(findNode(expanded, 'b0')).not.toBeNull();
    expect(findNode(expanded, 'b29')).toBeNull();
    expect(findNode(expanded, 'results~down')).toMatchObject({ interaction: { activate: true } });
    const scrolled = expandModel(
      model([drawer(many)]),
      phone,
      measureText,
      new Map([['results', 29]]),
    );
    expect(findNode(scrolled, 'b29')).not.toBeNull();
    const places = layoutScreen(scrolled.screen, phone, measureText);
    const bottom = places.get('results~scroll');
    expect((bottom?.y ?? 0) + (bottom?.height ?? 0)).toBeLessThanOrEqual(phone.height);
  });

  it('are walked with their content', () => {
    const ids = Array.from(walkNodes(model([drawer([button('inside')])])), ({ id }) => id);
    expect(ids).toEqual(expect.arrayContaining(['results', 'inside']));
  });
});

describe('intents with overlays', () => {
  it('offer dismiss for an overlay that can be closed', () => {
    const open = model([drawer([button('inside')])]);
    expect(isIntentOffered(open, { type: 'dismiss', nodeId: 'results' })).toBe(true);
    expect(isIntentOffered(open, { type: 'activate', nodeId: 'inside' })).toBe(true);
    // A drawer does not block the board.
    expect(isIntentOffered(open, { type: 'activate', nodeId: 'cell' })).toBe(true);
    const fixed = model([drawer([], { dismissible: false })]);
    expect(isIntentOffered(fixed, { type: 'dismiss', nodeId: 'results' })).toBe(false);
  });

  it('block everything behind an open dialog', () => {
    const open = model([drawer([button('confirm')], { style: 'dialog' })]);
    expect(isIntentOffered(open, { type: 'activate', nodeId: 'cell' })).toBe(false);
    expect(isIntentOffered(open, { type: 'activate', nodeId: 'confirm' })).toBe(true);
    expect(listOfferedIntents(open)).toEqual([
      { type: 'dismiss', nodeId: 'results' },
      { type: 'activate', nodeId: 'confirm' },
    ]);
  });
});
