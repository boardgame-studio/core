import { describe, expect, it } from 'vitest';
import {
  getScreenSize,
  layoutScreen,
  type MeasureText,
  type ScreenNode,
  type ScreenPanel,
} from '../src/index.js';

const screen = { width: 400, height: 300 };
/** Every letter is 10 wide. */
const measureText: MeasureText = (node) => ({
  width: node.text.length * 10,
  height: node.kind === 'text' ? node.size : 30,
});

const box = (id: string, width = 20, height = 10): ScreenNode => ({
  kind: 'shape',
  id,
  form: { type: 'rectangle', width, height },
});
const boxes = (count: number, width?: number) =>
  Array.from({ length: count }, (_item, index) => box(`${index}`, width));

function layout(panel: Omit<ScreenPanel, 'kind' | 'id' | 'layout'> & Partial<ScreenPanel>) {
  const places = layoutScreen(
    { panels: [{ kind: 'container', id: 'panel', layout: 'row', ...panel }] },
    screen,
    measureText,
  );
  return (id = 'panel') => {
    const { x, y, width, height } = places.get(id) ?? { x: NaN, y: NaN, width: NaN, height: NaN };
    return [x, y, width, height];
  };
}

describe('rows and columns', () => {
  it('put children next to each other with gaps and padding', () => {
    const at = layout({ gap: 5, padding: 2, children: [box('a'), box('b', 30, 20)] });
    expect(at()).toEqual([0, 0, 59, 24]);
    expect(at('a')).toEqual([2, 7, 20, 10]);
    expect(at('b')).toEqual([27, 2, 30, 20]);
  });

  it('put children below each other', () => {
    const at = layout({ layout: 'column', gap: 5, children: [box('a'), box('b', 30, 20)] });
    expect(at()).toEqual([0, 0, 30, 35]);
    expect(at('a')).toEqual([5, 0, 20, 10]);
    expect(at('b')).toEqual([0, 15, 30, 20]);
  });

  it.each([
    ['start', [0, 20]],
    ['center', [30, 50]],
    ['end', [60, 80]],
    ['space-between', [0, 80]],
  ] as const)('justify the children at %s', (justify, [first, second]) => {
    const at = layout({ width: 100, justify, children: boxes(2) });
    expect([at('0')[0], at('1')[0]]).toEqual([first, second]);
  });

  it.each([
    ['start', 0],
    ['center', 5],
    ['end', 10],
  ] as const)('align the children at %s', (align, y) => {
    expect(layout({ height: 20, align, children: [box('a')] })('a')).toEqual([0, y, 20, 10]);
  });

  it('move a child away from its place without moving the others', () => {
    const lifted = { ...box('b'), y: -8 };
    const at = layout({ children: [box('a'), lifted, box('c')] });
    expect(at('b')).toEqual([20, -8, 20, 10]);
    expect(at('c')).toEqual([40, 0, 20, 10]);
    expect(at()).toEqual([0, 0, 60, 10]);
  });

  it('leave no room for invisible children', () => {
    const at = layout({ gap: 5, children: [box('a'), { ...box('b'), visible: false }, box('c')] });
    expect(at('c')).toEqual([25, 0, 20, 10]);
    expect(at('b')[0]).toBeNaN();
    expect(at()).toEqual([0, 0, 45, 10]);
  });
});

describe('a hand of cards', () => {
  it('keeps the gap while there is room', () => {
    const at = layout({ overlap: true, gap: 4, children: boxes(5, 50) });
    expect(at('4')).toEqual([216, 0, 50, 10]);
  });

  it('overlaps the cards evenly when there is not enough room', () => {
    const at = layout({
      overlap: true,
      gap: 4,
      margin: 10,
      padding: 5,
      anchor: 'bottom',
      children: boxes(13, 60),
    });
    expect(at()).toEqual([10, 270, 380, 20]);
    expect(at('0')[0]).toBe(15);
    expect(at('1')[0]).toBeCloseTo(15 + 310 / 12);
    expect((at('12')[0] ?? 0) + 60).toBeCloseTo(385);
  });

  it('never moves a single card', () => {
    expect(layout({ overlap: true, children: [box('a', 500)] })('a')).toEqual([0, 0, 500, 10]);
  });
});

describe('absolute containers and nesting', () => {
  it('put the center of a child at its position', () => {
    const at = layout({
      layout: 'absolute',
      padding: 1,
      children: [
        { ...box('a'), x: 50, y: 40 },
        { kind: 'container', id: 'inner', layout: 'row', x: 10, y: 5, children: [box('b')] },
      ],
    });
    expect(at('a')).toEqual([41, 36, 20, 10]);
    expect(at('inner')).toEqual([11, 6, 20, 10]);
    expect(at('b')).toEqual([11, 6, 20, 10]);
    expect(at()).toEqual([0, 0, 62, 47]);
  });

  it('give nested containers only the room of their parent', () => {
    const hand: ScreenNode = {
      kind: 'container',
      id: 'hand',
      layout: 'row',
      overlap: true,
      children: boxes(4, 50),
    };
    const at = layout({ layout: 'column', width: 100, padding: 10, children: [hand] });
    expect(at('hand')).toEqual([10, 10, 80, 10]);
    expect(at('3')).toEqual([40, 10, 50, 10]);
  });
});

describe('panels', () => {
  it.each([
    ['top-left', 10, 10],
    ['top', 190, 10],
    ['top-right', 370, 10],
    ['left', 10, 145],
    ['center', 190, 145],
    ['right', 370, 145],
    ['bottom-left', 10, 280],
    ['bottom', 190, 280],
    ['bottom-right', 370, 280],
  ] as const)('stay at the %s', (anchor, x, y) => {
    expect(layout({ anchor, margin: 10, children: [box('a')] })()).toEqual([x, y, 20, 10]);
  });

  it('shrink to a screen that is smaller than their size', () => {
    const place = layout({
      anchor: 'top',
      margin: 10,
      width: 500,
      height: 20,
      justify: 'space-between',
      children: [box('a'), box('b')],
    });
    expect(place()).toEqual([10, 10, 380, 20]);
    expect(place('b')).toEqual([370, 15, 20, 10]);
  });
});

describe('sizes', () => {
  const sizeOf = (node: ScreenNode) => layout({ children: [node] })(node.id).slice(2);

  it('come from the node, or from the renderer for texts', () => {
    const text = { kind: 'text', id: 't', text: 'Hello', size: 12, color: '#000000' } as const;
    expect(sizeOf(text)).toEqual([50, 12]);
    expect(sizeOf({ ...text, scale: 2 })).toEqual([100, 24]);
    expect(sizeOf({ kind: 'button', id: 'b', text: 'Pass' })).toEqual([40, 30]);
    expect(sizeOf({ kind: 'button', id: 'b', text: 'Pass', width: 99 })).toEqual([99, 30]);
    expect(sizeOf({ kind: 'card', id: 'c', width: 6, height: 9, face: null })).toEqual([6, 9]);
    expect(sizeOf({ kind: 'sprite', id: 's', asset: 'a', width: 6, height: 9 })).toEqual([6, 9]);
    expect(sizeOf({ kind: 'shape', id: 's', form: { type: 'circle', radius: 5 } })).toEqual([
      10, 10,
    ]);
    const points = [
      { x: -5, y: 0 },
      { x: 3, y: 0 },
      { x: 0, y: 4 },
    ];
    expect(sizeOf({ kind: 'shape', id: 's', form: { type: 'polygon', points } })).toEqual([10, 8]);
  });

  it('tell small screens from large ones', () => {
    expect(getScreenSize({ width: 390, height: 844 })).toBe('compact');
    expect(getScreenSize({ width: 844, height: 390 })).toBe('compact');
    expect(getScreenSize({ width: 1280, height: 720 })).toBe('wide');
  });
});
