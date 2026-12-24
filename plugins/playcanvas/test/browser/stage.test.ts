import type * as pc from 'playcanvas';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import {
  createCamera,
  createPaint,
  createStage,
  createWater,
  pick,
  Shaper,
  type Stage,
} from '../../src/playcanvas/index.js';

async function start(): Promise<{ stage: Stage; element: HTMLElement }> {
  const element = document.createElement('div');
  element.style.cssText = 'position: relative; width: 320px; height: 240px';
  document.body.append(element);
  const stage = await createStage({ element, quality: 0, look: { horizon: '#000000' } });
  onTestFinished(() => {
    stage.stop();
    element.remove();
  });
  return { stage, element };
}
const box = (stage: Stage, material: pc.Material) => {
  const shaper = new Shaper(() => 0.5);
  shaper.lathe(
    [0, 0, 0],
    [
      { y: 0, radius: 1, paint: '#ff2020' },
      { y: 1, radius: 1, paint: '#ff2020' },
      { y: 1, radius: 0, paint: '#ff2020' },
    ],
    { sides: 12, turn: 0 },
  );
  return stage.show(shaper.build(stage.app.graphicsDevice), material);
};
/** The color in the middle of the picture, right after it was drawn. */
const middle = (stage: Stage) =>
  new Promise<number[]>((done) => {
    let pictures = 0;
    const read = () => {
      if (++pictures < 6) return;
      stage.app.off('frameend', read);
      const copy = document.createElement('canvas');
      const { width, height } = stage.canvas;
      const context = copy.getContext('2d');
      context?.drawImage(stage.canvas, width / 2, height / 2, 1, 1, 0, 0, 1, 1);
      done([...(context?.getImageData(0, 0, 1, 1).data ?? [])]);
    };
    stage.app.on('frameend', read);
    stage.wake();
  });
const POSE = { x: 0, y: 0.5, z: 0, turn: 0, tilt: 45, distance: 8 };

describe('the stage', () => {
  it('draws the colors of the vertices, and follows its element', async () => {
    const { stage, element } = await start();
    box(stage, createPaint({ hasWind: true }));
    onTestFinished(createCamera({ stage, pose: POSE }).stop);
    const [red = 0, green = 0] = await middle(stage);
    expect(red).toBeGreaterThan(100);
    expect(green).toBeLessThan(red / 2);
    element.style.width = '400px';
    await vi.waitFor(() => {
      expect(stage.canvas.width / stage.canvas.height).toBeCloseTo(400 / 240, 1);
    });
  });

  it('draws water', async () => {
    const { stage } = await start();
    const shaper = new Shaper(() => 0.5);
    // The middle of a river: `u` is far from both banks.
    const uv = [0, 1, 2].map(() => [0.5, 0] as const);
    shaper.triangle(
      [
        [-6, 0.5, 6],
        [6, 0.5, 6],
        [0, 0.5, -6],
      ],
      '#ffffff',
      { uv },
    );
    const water = createWater(stage.app.graphicsDevice, { shallow: '#40c0ff', deep: '#0040ff' });
    stage.show(shaper.build(stage.app.graphicsDevice), water);
    onTestFinished(createCamera({ stage, pose: POSE }).stop);
    const [red = 0, , blue = 0] = await middle(stage);
    expect(blue).toBeGreaterThan(red + 40);
  });

  it('finds what a tap means, and tells a tap from a drag', async () => {
    const { stage } = await start();
    const taps: (string | null)[] = [];
    const camera = createCamera({
      stage,
      pose: POSE,
      onTap: (ray) =>
        taps.push(pick(ray, [{ id: 'drum', at: { x: 0, y: 0, z: 0 }, radius: 1, height: 1 }])),
    });
    onTestFinished(camera.stop);
    await middle(stage);
    const { left, top } = stage.canvas.getBoundingClientRect();
    const send = (type: string, x: number, y: number) =>
      stage.canvas.dispatchEvent(
        new PointerEvent(type, { pointerId: 1, clientX: left + x, clientY: top + y, buttons: 1 }),
      );
    vi.spyOn(stage.canvas, 'setPointerCapture').mockImplementation(() => undefined);
    send('pointerdown', 160, 120);
    send('pointerup', 160, 120);
    send('pointerdown', 5, 5);
    send('pointerup', 5, 5);
    send('pointerdown', 160, 120);
    send('pointermove', 200, 120);
    send('pointerup', 200, 120);
    expect(taps).toEqual(['drum', null]);
    const { x, y, isBehind } = stage.project(0, 0.5, 0);
    expect(isBehind).toBe(false);
    expect(Math.abs(y - 120)).toBeLessThan(2);
    expect(Math.abs(x - 160)).toBeLessThan(60);
  });

  it('leaves nothing behind', async () => {
    const { stage, element } = await start();
    const over = stage.motion.play(() => undefined, { duration: 60_000 });
    stage.stop();
    stage.stop();
    await over;
    expect(element.childElementCount).toBe(0);
  });
});
