import {
  parallel,
  type GamePresentationModel,
  type WorldNode,
} from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { cdp } from 'vitest/browser';
import { PixiRenderer } from '../../src/index.js';
import { assets, getFixture, mountRenderer } from './stage.js';

const SIZE = 40;
const CELL = 50;

/**
 * A board with 1600 cells, 800 pieces with a number, and 800 pieces that can be dragged. The
 * reference games have fewer than 80 nodes.
 */
function createLargeModel(revision: number, shift = 0): GamePresentationModel {
  const places = Array.from({ length: SIZE * SIZE }, (_item, index) => index);
  const getPoint = (index: number) => ({
    x: (index % SIZE) * CELL,
    y: Math.floor(index / SIZE) * CELL,
  });
  const cells = places.map((index): WorldNode => ({
    kind: 'shape',
    id: `cell-${index}`,
    label: `Cell ${index}`,
    ...getPoint(index),
    form: { type: 'rectangle', width: CELL - 4, height: CELL - 4, radius: 4 },
    fill: '#3e4c59',
    interaction: { activate: true },
  }));
  const pieces = places.map((index): WorldNode => {
    const { x, y } = getPoint(index);
    const isMoved = index === 0;
    const place = { x: x + (isMoved ? shift : 0), y };
    if (index % 2 === 0) {
      return {
        kind: 'shape',
        id: `piece-${index}`,
        label: `Piece ${index}`,
        ...place,
        form: { type: 'circle', radius: 16 },
        fill: '#e66a6a',
        interaction: { drag: { targets: ['cell-1', 'cell-2'] } },
      };
    }
    return {
      kind: 'group',
      id: `piece-${index}`,
      ...place,
      children: [
        {
          kind: 'text',
          id: `number-${index}`,
          text: `${index % 20}`,
          size: 18,
          color: '#ffffff',
        },
      ],
    };
  });
  return {
    version: 1,
    revision,
    world: {
      camera: { bounds: { x: -50, y: -50, width: SIZE * CELL + 50, height: SIZE * CELL + 50 } },
      children: [...cells, ...pieces],
    },
    screen: { panels: [] },
  };
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Returns the median time in milliseconds. */
async function measure(times: number, action: (index: number) => unknown): Promise<number> {
  const results: number[] = [];
  for (let index = 0; index < times; index++) {
    const start = performance.now();
    await action(index);
    results.push(performance.now() - start);
    await nextFrame();
  }
  return results.toSorted((a, b) => a - b)[Math.floor(times / 2)] ?? 0;
}

describe('a board with 4000 nodes', () => {
  // The limits are in docs/PERFORMANCE.md. They are far above the measured times, so that only a
  // real mistake fails, and not a slow computer.
  it('stays within the budget', { timeout: 60_000 }, async ({ annotate }) => {
    const { renderer, stage } = await mountRenderer({ width: 1280, height: 720 });
    const first = await measure(1, () => renderer.render(createLargeModel(0)));
    await nextFrame();
    const models = Array.from({ length: 10 }, (_item, index) =>
      createLargeModel(index + 1, index % 2 === 0 ? 10 : 0),
    );
    const change = await measure(10, (index) =>
      renderer.render(models[index] ?? createLargeModel(0)),
    );
    const canvas = stage.querySelector('canvas');
    const hover = await measure(10, (index) =>
      canvas?.dispatchEvent(
        new PointerEvent('pointermove', { clientX: 300 + 20 * index, clientY: 200, buttons: 0 }),
      ),
    );
    const wheel = await measure(10, () =>
      canvas?.dispatchEvent(new WheelEvent('wheel', { clientX: 600, clientY: 300, deltaY: -5 })),
    );
    void renderer.render(
      createLargeModel(20, 500),
      parallel({ kind: 'move', nodeId: 'piece-0', duration: 600 }),
    );
    await new Promise((resolve) => setTimeout(resolve, 500));
    renderer.skipEffects();
    const { frameTime, longestFrameTime, nodeCount, textureCount } = renderer.getStats();

    const results = { first, change, hover, wheel, frameTime, longestFrameTime };
    const rounded = Object.entries(results).map(([name, time]) => `${name} ${time.toFixed(1)} ms`);
    await annotate([...rounded, `${nodeCount} nodes`, `${textureCount} textures`].join(', '));
    expect(nodeCount).toBe(4000);
    expect(first).toBeLessThan(5000);
    expect(change).toBeLessThan(500);
    expect(hover).toBeLessThan(100);
    expect(wheel).toBeLessThan(250);
    expect(frameTime).toBeLessThan(100);
  });
});

interface Session {
  send(method: 'Performance.getMetrics'): Promise<{ metrics: { name: string; value: number }[] }>;
  send(method: string): Promise<unknown>;
}

describe('mounting again and again', () => {
  // It counts memory, not time. Next to other test files, starting WebGL can take seconds.
  it('leaves no memory and no listeners', { timeout: 240_000 }, async ({ annotate }) => {
    const { screen, previous, model, effect } = getFixture('hearts-trick');
    const session = cdp() as unknown as Session;
    await session.send('Performance.enable');

    const mountAndDestroy = async () => {
      const target = document.createElement('div');
      target.style.cssText = `position: fixed; width: ${screen.width}px; height: ${screen.height}px`;
      document.body.append(target);
      const renderer = new PixiRenderer({ assets });
      await renderer.mount(target);
      if (previous) await renderer.render(previous);
      void renderer.render(model, effect);
      await nextFrame();
      await nextFrame();
      await renderer.destroy();
      target.remove();
    };
    const getUse = async () => {
      await session.send('HeapProfiler.collectGarbage');
      const { metrics } = await session.send('Performance.getMetrics');
      const get = (name: string) => metrics.find((metric) => metric.name === name)?.value ?? NaN;
      return {
        heap: get('JSHeapUsedSize') / 1024 ** 2,
        listeners: get('JSEventListeners'),
        elements: get('Nodes'),
      };
    };

    // The first ones fill caches.
    for (let round = 0; round < 5; round++) await mountAndDestroy();
    const before = await getUse();
    for (let round = 0; round < 20; round++) await mountAndDestroy();
    const after = await getUse();
    await annotate(`${JSON.stringify(before)} -> ${JSON.stringify(after)}`);
    expect(after.listeners - before.listeners).toBeLessThan(10);
    expect(after.elements - before.elements).toBeLessThan(40);
    // PixiJS itself keeps about 10 KB for each renderer.
    expect(after.heap - before.heap).toBeLessThan(2);
  });
});
