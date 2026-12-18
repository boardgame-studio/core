import type {
  GamePresentationModel,
  InteractionIntent,
  Point,
  WorldNode,
} from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { getFixture, mountRenderer } from './stage.js';

const stage = page.getByTestId('stage');
const size = { width: 400, height: 300 };

const circle = (id: string, x: number, change: Partial<WorldNode> = {}): WorldNode =>
  ({
    kind: 'shape',
    id,
    label: id,
    x,
    y: 80,
    form: { type: 'circle', radius: 30 },
    fill: '#3e6b89',
    ...change,
  }) as WorldNode;

const piece = (change: Partial<WorldNode> = {}) =>
  circle('piece', 60, {
    layer: 1,
    interaction: { activate: true, drag: { targets: ['left', 'right'] } },
    ...change,
  });

const show = (
  children: readonly WorldNode[],
  panels: GamePresentationModel['screen']['panels'] = [],
): GamePresentationModel => ({
  version: 1,
  revision: 0,
  world: { background: '#20303c', children },
  screen: { panels },
});
const places = [circle('left', 180), circle('right', 320)];

async function mount(model: GamePresentationModel) {
  const { renderer, stage: element } = await mountRenderer(size);
  const intents: InteractionIntent[] = [];
  renderer.onIntent((intent) => intents.push(intent));
  await renderer.render(model);
  return { renderer, intents, element };
}
const click = (x: number, y: number) => userEvent.click(stage, { position: { x, y } });
const dragTo = (from: Point, to: Point) =>
  userEvent.dragAndDrop(stage, stage, { sourcePosition: from, targetPosition: to, steps: 5 });

/** Moves the mouse in steps, so that a test can look at the picture in between. */
function send(element: HTMLElement, type: string, x: number, y: number): void {
  const event = new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true });
  element.querySelector('canvas')?.dispatchEvent(event);
}

describe('a click', () => {
  it('on a usable group counts in the whole box around its children', async () => {
    const { intents } = await mount(
      show([
        {
          kind: 'group',
          id: 'pair',
          label: 'Pair',
          interaction: { activate: true },
          children: [circle('left-half', 60), circle('right-half', 200)],
        },
      ]),
    );
    // Between the two circles, where no child is.
    await click(130, 80);
    // Outside of the box.
    await click(330, 80);
    expect(intents).toEqual([{ type: 'activate', nodeId: 'pair' }]);
  });

  it('activates or selects the node below it', async () => {
    const { intents } = await mount(
      show([
        circle('a', 60, { interaction: { activate: true } }),
        circle('b', 180, { interaction: { select: { selected: false } } }),
        circle('c', 320),
      ]),
    );
    for (const x of [60, 180, 320]) await click(x, 80);
    // The corner of the square around the circle.
    await click(85, 105);
    expect(intents).toEqual([
      { type: 'activate', nodeId: 'a' },
      { type: 'select', nodeId: 'b' },
    ]);
  });

  it('reaches a cell below a piece, but never a disabled or covered node', async () => {
    const usable = { interaction: { activate: true } };
    const { intents } = await mount(
      show(
        [
          circle('cell', 60, usable),
          circle('mark', 60),
          circle('below', 180, usable),
          circle('disabled', 180, { interaction: { activate: true, disabled: true } }),
          circle('covered', 370, { ...usable, y: 30 }),
        ],
        [
          {
            kind: 'container',
            id: 'panel',
            layout: 'row',
            anchor: 'top-right',
            width: 80,
            height: 60,
            background: { fill: '#323f4b' },
            children: [],
          },
        ],
      ),
    );
    await click(60, 80);
    await click(180, 80);
    await click(370, 30);
    expect(intents).toEqual([{ type: 'activate', nodeId: 'cell' }]);
  });

  it('on a child means the group that can be used', async () => {
    const { intents } = await mount(
      show([
        {
          kind: 'group',
          id: 'group',
          x: 100,
          scale: 2,
          label: 'Group',
          interaction: { activate: true },
          children: [circle('child', 20, { y: 40 })],
        },
      ]),
    );
    await click(140, 130);
    expect(intents).toEqual([{ type: 'activate', nodeId: 'group' }]);
  });

  it('uses the front card of a hand', async () => {
    const { screen, model } = getFixture('hearts-pass');
    const { renderer } = await mountRenderer(screen);
    const intents: InteractionIntent[] = [];
    renderer.onIntent((intent) => intents.push(intent));
    await renderer.render(model);
    // Both cards are here, and the second one covers the first one.
    await click(65, 700);
    expect(intents).toEqual([{ type: 'select', nodeId: 'card-1-TC' }]);
  });
});

describe('a drag', () => {
  it('ends on a target, and stays there until the next model', async () => {
    const model = show([...places, piece()]);
    const { renderer, intents } = await mount(model);
    await dragTo({ x: 70, y: 85 }, { x: 330, y: 90 });
    expect(intents).toEqual([{ type: 'drag-end', nodeId: 'piece', targetId: 'right' }]);
    await userEvent.hover(stage, { position: { x: 5, y: 290 } });
    await expect.element(stage).toMatchScreenshot('drag-dropped');
    await renderer.render(model);
    await expect.element(stage).toMatchScreenshot('drag-start');
  });

  it('returns the node when it ends somewhere else', async () => {
    const { intents } = await mount(show([...places, piece()]));
    await dragTo({ x: 60, y: 80 }, { x: 250, y: 250 });
    await userEvent.hover(stage, { position: { x: 5, y: 290 } });
    expect(intents).toEqual([]);
    await expect.element(stage).toMatchScreenshot('drag-start');
  });

  it('shows the targets, and can be cancelled', async () => {
    const { element, intents } = await mount(show([...places, piece()]));
    send(element, 'pointerdown', 60, 80);
    send(element, 'pointermove', 100, 100);
    send(element, 'pointermove', 190, 90);
    await expect.element(stage).toMatchScreenshot('drag-targets');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    send(element, 'pointerup', 190, 90);
    send(element, 'pointermove', 5, 290);
    expect(intents).toEqual([]);
    await expect.element(stage).toMatchScreenshot('drag-start');
  });

  it('continues with a new model while it is possible', async () => {
    const { renderer, element, intents } = await mount(show([...places, piece()]));
    send(element, 'pointerdown', 60, 80);
    send(element, 'pointermove', 100, 100);
    await renderer.render(show([...places, circle('other', 60, { y: 200 }), piece()]));
    send(element, 'pointermove', 180, 80);
    send(element, 'pointerup', 180, 80);
    expect(intents).toEqual([{ type: 'drag-end', nodeId: 'piece', targetId: 'left' }]);

    send(element, 'pointerdown', 60, 80);
    send(element, 'pointermove', 100, 100);
    await renderer.render(show([...places, piece({ interaction: { activate: true } })]));
    send(element, 'pointerup', 180, 80);
    expect(intents).toHaveLength(1);
    // The dragged node can also disappear.
    await renderer.render(show([...places, piece()]));
    send(element, 'pointerdown', 60, 80);
    send(element, 'pointermove', 100, 100);
    await renderer.render(show(places));
    send(element, 'pointerup', 180, 80);
    expect(intents).toHaveLength(1);
  });

  it('can start in a hand and end on the board', async () => {
    const card: GamePresentationModel['screen']['panels'][number]['children'][number] = {
      kind: 'card',
      id: 'card',
      label: 'Card',
      width: 50,
      height: 70,
      face: { text: '7', symbol: '♠' },
      interaction: { drag: { targets: ['right'] } },
    };
    const { intents } = await mount({
      ...show(places, [
        { kind: 'container', id: 'hand', layout: 'row', anchor: 'bottom', children: [card] },
      ]),
      world: {
        camera: { bounds: { x: 0, y: 0, width: 800, height: 600 } },
        children: [circle('right', 640, { y: 160 })],
      },
    });
    await dragTo({ x: 200, y: 265 }, { x: 320, y: 80 });
    expect(intents).toEqual([{ type: 'drag-end', nodeId: 'card', targetId: 'right' }]);
  });
});

describe('feedback', () => {
  it('shows that a node can be used', async () => {
    const { element } = await mount(
      show([
        circle('a', 60, { interaction: { activate: true } }),
        circle('b', 180, { interaction: { activate: true, disabled: true } }),
        circle('c', 320, { interaction: { drag: { targets: ['a'] } } }),
      ]),
    );
    const cursorAt = (x: number) => {
      send(element, 'pointermove', x, 80);
      return element.querySelector('canvas')?.style.cursor;
    };
    expect([180, 320, 10, 60].map(cursorAt)).toEqual(['', 'grab', '', 'pointer']);
    await expect.element(stage).toMatchScreenshot('hover');
  });
});
