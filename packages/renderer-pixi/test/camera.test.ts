import type { CameraModel, Point, Size } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { Camera } from '../src/camera/camera.js';

const bounds = { x: -100, y: 50, width: 200, height: 100 };
const square = { width: 400, height: 400 };

function createCamera(model: CameraModel | null = { bounds }, screen: Size = square): Camera {
  const camera = new Camera();
  camera.update(model, screen);
  return camera;
}
const expectPoint = ({ x, y }: Point, expected: Point) => {
  expect(x).toBeCloseTo(expected.x, 6);
  expect(y).toBeCloseTo(expected.y, 6);
};

describe('the first picture', () => {
  it('shows the whole board', () => {
    expect(createCamera().view).toEqual({ scale: 2, x: 200, y: 0 });
    expect(createCamera({ bounds }, { width: 800, height: 100 }).view).toEqual({
      scale: 1,
      x: 400,
      y: -50,
    });
  });

  it('leaves the insets free', () => {
    const { view } = createCamera({ bounds, insets: { top: 100, left: 200 } });
    expect(view).toEqual({ scale: 1, x: 300, y: 150 });
  });

  it('keeps a positive scale without any room', () => {
    expect(createCamera({ bounds, insets: { left: 500 } }).view.scale).toBeGreaterThan(0);
  });
});

describe('zooming', () => {
  it.each([
    [1.5, { x: 200, y: 200 }],
    [2.5, { x: 120, y: 180 }],
    [3.9, { x: 300, y: 250 }],
  ])('by %d keeps the point %o in its place', (factor, point) => {
    const camera = createCamera();
    const before = camera.toWorld(point);
    camera.zoomBy(factor, point);
    expect(camera.view.scale).toBeCloseTo(2 * factor);
    expectPoint(camera.toWorld(point), before);
  });

  it('stays between the whole board and the limit of the model', () => {
    const camera = createCamera();
    camera.zoomBy(100, { x: 200, y: 200 });
    expect(camera.view.scale).toBe(8);
    camera.zoomBy(0.001, { x: 0, y: 0 });
    expect(camera.view).toEqual(createCamera().view);

    const small = createCamera({ bounds, maxZoom: 1.5 });
    small.zoomBy(100, { x: 200, y: 200 });
    expect(small.view.scale).toBe(3);
  });
});

describe('moving', () => {
  it('follows the pointer, and stops at the edge of the board', () => {
    const camera = createCamera();
    camera.zoomBy(4, { x: 200, y: 200 });
    const { x, y } = camera.view;
    camera.panBy(30, -20);
    expect(camera.view).toMatchObject({ x: x + 30, y: y - 20 });
    camera.panBy(10_000, 10_000);
    expectPoint(camera.toScreen({ x: bounds.x, y: bounds.y }), { x: 0, y: 0 });
    camera.panBy(-10_000, -10_000);
    expectPoint(camera.toScreen({ x: 100, y: 150 }), { x: 400, y: 400 });
  });

  it('keeps a side in the middle while all of it is visible', () => {
    const camera = createCamera();
    camera.zoomBy(1.5, { x: 200, y: 200 });
    camera.panBy(-5, 50);
    // 100 units at a scale of 3 need 300 of 400 pixels.
    expect(camera.toScreen({ x: 0, y: 50 }).y).toBeCloseTo(50);
    expect(camera.toScreen({ x: 0, y: 50 }).x).toBeCloseTo(195);
  });
});

describe('a new model', () => {
  const zoomed = (model: CameraModel) => {
    const camera = createCamera(model);
    camera.zoomBy(2, { x: 100, y: 100 });
    return camera;
  };

  it('does not move the camera of the player', () => {
    const camera = zoomed({ bounds, resetKey: 'round-1' });
    const { view } = camera;
    camera.update({ bounds: { ...bounds }, resetKey: 'round-1' }, square);
    expect(camera.view).toEqual(view);
  });

  it('can show the whole board again', () => {
    const camera = zoomed({ bounds, resetKey: 'round-1' });
    camera.update({ bounds, resetKey: 'round-2' }, square);
    expect(camera.view).toEqual(createCamera().view);
  });

  it('keeps the middle of the picture on another screen', () => {
    const camera = zoomed({ bounds });
    const middle = camera.toWorld({ x: 200, y: 200 });
    camera.update({ bounds }, { width: 600, height: 400 });
    expectPoint(camera.toWorld({ x: 300, y: 200 }), middle);
  });

  it('keeps the limits when the board changes', () => {
    const camera = zoomed({ bounds });
    camera.update({ bounds: { ...bounds, width: 50 } }, square);
    expect(camera.toWorld({ x: 400, y: 0 }).x).toBeLessThanOrEqual(-50 + 1e-6);
  });
});

describe('without a camera in the model', () => {
  it('nothing moves', () => {
    const camera = createCamera(null);
    expect(camera.canMove).toBe(false);
    camera.zoomBy(2, { x: 10, y: 10 });
    camera.panBy(10, 10);
    camera.fit();
    expect(camera.view).toEqual({ x: 0, y: 0, scale: 1 });
  });
});

describe('coordinates', () => {
  it('convert in both directions at every zoom', () => {
    for (const factor of [1, 1.3, 2.7, 4]) {
      const camera = createCamera({ bounds, insets: { top: 30, left: 10 } });
      camera.zoomBy(factor, { x: 90, y: 310 });
      const point = { x: 12.5, y: 77 };
      expectPoint(camera.toWorld(camera.toScreen(point)), point);
    }
  });
});
