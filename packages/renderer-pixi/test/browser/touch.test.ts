import type {
  GamePresentationModel,
  InteractionIntent,
} from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { cdp, page } from 'vitest/browser';
import { mountRenderer } from './stage.js';

const stage = page.getByTestId('stage');
const size = { width: 400, height: 300 };

interface Session {
  send(method: string, parameters: object): Promise<unknown>;
}

/** Sends real touches through the browser. Each finger is a pair of coordinates. */
async function touch(
  type: 'touchStart' | 'touchMove' | 'touchEnd',
  ...fingers: readonly (readonly [number, number])[]
): Promise<void> {
  // The test page is a frame, but the browser counts from the corner of the window.
  const { left = 0, top = 0 } = window.frameElement?.getBoundingClientRect() ?? {};
  await (cdp() as unknown as Session).send('Input.dispatchTouchEvent', {
    type,
    touchPoints: fingers.map(([x, y], id) => ({ id, x: x + left, y: y + top })),
  });
}

const model: GamePresentationModel = {
  version: 1,
  revision: 0,
  world: {
    background: '#20303c',
    camera: { bounds: { x: 0, y: 0, width: 400, height: 300 } },
    children: [
      {
        kind: 'shape',
        id: 'cell',
        label: 'Cell',
        x: 300,
        y: 150,
        form: { type: 'rectangle', width: 100, height: 100 },
        fill: '#54705a',
        interaction: { activate: true },
      },
      {
        kind: 'shape',
        id: 'piece',
        label: 'Piece',
        x: 80,
        y: 150,
        form: { type: 'circle', radius: 20 },
        fill: '#e66a6a',
        interaction: { drag: { targets: ['cell'] } },
      },
    ],
  },
  screen: { panels: [] },
};

async function mount() {
  const { renderer, stage: element } = await mountRenderer(size);
  const intents: InteractionIntent[] = [];
  renderer.onIntent((intent) => intents.push(intent));
  await renderer.render(model);
  return { renderer, element, intents };
}

describe('a finger', () => {
  it('taps a node, also a little next to it', async () => {
    const { intents } = await mount();
    for (const x of [300, 242, 225]) {
      await touch('touchStart', [x, 150]);
      await touch('touchMove', [x + 4, 154]);
      await touch('touchEnd');
    }
    expect(intents).toEqual([
      { type: 'activate', nodeId: 'cell' },
      { type: 'activate', nodeId: 'cell' },
    ]);
    // No feedback stays after the finger is gone.
    await expect.element(stage).toMatchScreenshot('touch-start');
  });

  it('drags a piece, and does not move the board', async () => {
    const { intents, element } = await mount();
    element.style.height = '2000px';
    await touch('touchStart', [80, 150]);
    for (const x of [120, 200, 300]) await touch('touchMove', [x, 100]);
    await touch('touchEnd');
    expect(intents).toEqual([{ type: 'drag-end', nodeId: 'piece', targetId: 'cell' }]);
    await expect.element(stage).toMatchScreenshot('touch-dropped');
    expect(window.scrollY).toBe(0);
  });
});

describe('two fingers', () => {
  it('zoom and move the board', async () => {
    const { intents, renderer } = await mount();
    await touch('touchStart', [300, 150]);
    await touch('touchStart', [300, 150], [350, 150]);
    for (const step of [1, 2, 3, 4]) {
      await touch('touchMove', [300 - 25 * step, 150], [350, 150 + 10 * step]);
    }
    await touch('touchEnd');
    expect(intents).toEqual([]);
    expect(window.visualViewport?.scale).toBe(1);
    await expect.element(stage).toMatchScreenshot('touch-pinch');
    renderer.showWholeBoard();
    await expect.element(stage).toMatchScreenshot('touch-start');
  });

  it('cancel a drag', async () => {
    const { intents } = await mount();
    await touch('touchStart', [80, 150]);
    await touch('touchMove', [300, 150]);
    await touch('touchStart', [300, 150], [20, 20]);
    await touch('touchEnd');
    expect(intents).toEqual([]);
    await expect.element(stage).toMatchScreenshot('touch-start');
  });

  it('become one finger that moves the board', async () => {
    const { intents } = await mount();
    await touch('touchStart', [150, 150]);
    await touch('touchStart', [150, 150], [200, 150]);
    await touch('touchMove', [100, 150], [250, 150]);
    await touch('touchEnd', [100, 150]);
    await touch('touchMove', [160, 200]);
    await touch('touchEnd');
    expect(intents).toEqual([]);
    await expect.element(stage).toMatchScreenshot('touch-pan');
  });
});
