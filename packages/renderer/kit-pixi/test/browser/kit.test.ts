import { Graphics } from 'pixi.js';
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
  Camera,
  connectPointer,
  createAccessLayer,
  loadAssets,
  startPixi,
  tween,
  type PointerHandler,
} from '../../src/index.js';

const SVG = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10"><rect width="20" height="10" fill="red"/></svg>',
)}`;

/** An element with a size until the end of the test. */
function mount(
  style = 'position: fixed; left: 0; top: 0; width: 200px; height: 100px',
): HTMLElement {
  const element = document.createElement('div');
  element.style.cssText = style;
  document.body.append(element);
  onTestFinished(() => {
    element.remove();
  });
  return element;
}

const nextFrame = () =>
  new Promise((resolve) => {
    requestAnimationFrame(resolve);
  });

describe('startPixi', () => {
  it('fills the element, follows its size, and draws what the renderer adds', async () => {
    const element = mount();
    const sizes: string[] = [];
    const pixi = await startPixi(element, {
      background: '#00ff00',
      onResize: ({ width, height }) => sizes.push(`${String(width)}x${String(height)}`),
    });
    onTestFinished(() => {
      pixi.stop();
    });
    expect(element.querySelector('canvas')).toBe(pixi.canvas);
    expect(pixi.size).toEqual({ width: 200, height: 100 });
    pixi.stage.addChild(new Graphics().rect(0, 0, 10, 10).fill('#ff0000'));
    pixi.draw();
    element.style.width = '300px';
    await expect.poll(() => pixi.size.width).toBe(300);
    expect(sizes).toEqual(['300x100']);
    pixi.stop();
    expect(element.querySelector('canvas')).toBeNull();
  });
});

describe('loadAssets', () => {
  it('loads images by asset ID, and reports a broken or missing one once', async () => {
    const errors: string[] = [];
    const progress: string[] = [];
    const assets = await loadAssets(
      { card: SVG, broken: 'data:image/png;base64,AAAA', notes: 'notes.txt' },
      {
        onError: (error) => errors.push(error.message),
        onProgress: (loaded, total) => progress.push(`${String(loaded)}/${String(total)}`),
      },
    );
    onTestFinished(() => {
      assets.destroy();
    });
    // SVG images are drawn large, so that they stay sharp when the player zooms in.
    expect(assets.getTexture('card')?.width).toBe(512);
    expect(assets.getTexture('broken')).toBeNull();
    expect(assets.getTexture('ghost')).toBeNull();
    expect(assets.getTexture('ghost')).toBeNull();
    expect(errors).toEqual([
      'The asset "broken" cannot be loaded.',
      'The game has no image with the asset ID "ghost".',
    ]);
    expect(progress.at(-1)).toBe('2/2');
  });
});

describe('Camera', () => {
  const frame = { bounds: { x: 0, y: 0, width: 100, height: 50 } };

  it('shows the whole board in the free part of the screen', () => {
    const camera = new Camera();
    camera.update({ ...frame, insets: { top: 20 } }, { width: 200, height: 120 });
    expect(camera.view).toEqual({ x: 0, y: 20, scale: 2 });
    expect(camera.toWorld({ x: 100, y: 70 })).toEqual({ x: 50, y: 25 });
    expect(camera.toScreen({ x: 50, y: 25 })).toEqual({ x: 100, y: 70 });
  });

  it('zooms around a point, stays inside the board, and keeps its place until a reset', () => {
    const camera = new Camera();
    camera.update(frame, { width: 100, height: 50 });
    expect(camera.canMove).toBe(true);
    camera.zoomBy(2, { x: 0, y: 0 });
    expect(camera.view).toEqual({ x: 0, y: 0, scale: 2 });
    camera.panBy(1000, 1000);
    expect(camera.view).toEqual({ x: 0, y: 0, scale: 2 });
    camera.panBy(-30, 0);
    expect(camera.view.x).toBe(-30);
    camera.update(frame, { width: 100, height: 50 });
    expect(camera.view.x).toBe(-30);
    camera.update({ ...frame, resetKey: 2 }, { width: 100, height: 50 });
    expect(camera.view).toEqual({ x: 0, y: 0, scale: 1 });
  });

  it('keeps a board with a zoom of 1 still', () => {
    const camera = new Camera();
    camera.update({ ...frame, maxZoom: 1 }, { width: 100, height: 50 });
    expect(camera.canMove).toBe(false);
    camera.zoomBy(3, { x: 50, y: 25 });
    expect(camera.view.scale).toBe(1);
  });
});

describe('connectPointer', () => {
  function track(movement: 'drag' | 'pan' | 'nothing') {
    const element = mount();
    const calls: string[] = [];
    const handler: PointerHandler = {
      hover: (point) => calls.push(point ? `hover ${String(point.x)}` : 'hover none'),
      press: (point) => {
        calls.push(`press ${String(point.x)}`);
        return movement;
      },
      click: (point) => calls.push(`click ${String(point.x)}`),
      drag: (point) => calls.push(`drag ${String(point.x)}`),
      drop: (point) => calls.push(`drop ${String(point.x)}`),
      cancel: () => calls.push('cancel'),
      panBy: (x) => calls.push(`pan ${String(x)}`),
      zoomBy: (factor) => calls.push(`zoom ${factor > 1 ? 'in' : 'out'}`),
      canMove: () => true,
    };
    const stop = connectPointer(element, handler);
    onTestFinished(stop);
    const send = (type: string, x: number) => {
      element.dispatchEvent(
        new PointerEvent(type, { clientX: x, clientY: 10, pointerId: 1, bubbles: true }),
      );
    };
    return { element, calls, send };
  }

  it('tells a click from a drag', () => {
    const { calls, send } = track('drag');
    send('pointerdown', 10);
    send('pointerup', 12);
    send('pointerdown', 10);
    send('pointermove', 40);
    send('pointerup', 50);
    expect(calls).toEqual([
      'press 10',
      'click 12',
      'hover 12',
      'press 10',
      'drag 40',
      'drop 50',
      'hover 50',
    ]);
  });

  it('pans the board, and cancels a drag with Escape', () => {
    const { calls, send } = track('pan');
    send('pointerdown', 10);
    send('pointermove', 30);
    send('pointermove', 35);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(calls).toEqual(['press 10', 'pan 20', 'pan 5', 'cancel']);
  });

  it('zooms with the wheel', () => {
    const { element, calls } = track('nothing');
    element.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -100, bubbles: true, cancelable: true }),
    );
    expect(calls).toEqual(['zoom in']);
  });
});

describe('tween', () => {
  it('steps from 0 to 1 over the frames, and resolves at the end', async () => {
    const steps: number[] = [];
    await tween({ duration: 50, onUpdate: (progress) => steps.push(progress) });
    expect(steps[0]).toBe(0);
    expect(steps.at(-1)).toBe(1);
    expect(steps.length).toBeGreaterThan(2);
  });

  it('ends at once without a duration, or when it is stopped', async () => {
    const steps: number[] = [];
    await tween({ duration: 0, onUpdate: (progress) => steps.push(progress) });
    expect(steps).toEqual([1]);
    const controller = new AbortController();
    const running = tween({
      duration: 10_000,
      onUpdate: (progress) => steps.push(progress),
      signal: controller.signal,
    });
    await nextFrame();
    controller.abort();
    await running;
    expect(steps.at(-1)).toBe(1);
  });
});

describe('createAccessLayer', () => {
  it('lets the keyboard and screen readers use the things on the canvas', async () => {
    const element = mount();
    const used: string[] = [];
    const layer = createAccessLayer({ label: 'Board', onActivate: (id) => used.push(id) });
    element.append(layer.element);
    onTestFinished(layer.stop);
    const bounds = { x: 0, y: 0, width: 40, height: 40 };
    layer.update([
      { id: 'title', label: 'Your turn', bounds },
      { id: 'a', label: 'Field A', bounds, isUsable: true },
      { id: 'b', label: 'Field B', bounds: { ...bounds, x: 50 }, isUsable: true, isPressed: true },
    ]);
    expect(page.getByRole('img', { name: 'Your turn' }).elements()).toHaveLength(1);
    await expect
      .element(page.getByRole('button', { name: 'Field B', pressed: true }))
      .toBeInTheDocument();
    page.getByRole('button', { name: 'Field A' }).element().focus();
    await userEvent.keyboard('{Enter}');
    expect(used).toEqual(['a']);
    layer.update([{ id: 'a', label: 'Field A', bounds, isUsable: true, isDisabled: true }]);
    page.getByRole('button', { name: 'Field A' }).element().focus();
    await userEvent.keyboard('{Enter}');
    expect(used).toEqual(['a']);
    // The focused thing keeps the focus when the things change around it.
    const focused = page.getByRole('button', { name: 'Field A' }).element();
    if (!(focused instanceof HTMLElement)) throw new Error('No button');
    focused.focus();
    layer.update([
      { id: 'c', label: 'Field C', bounds, isUsable: true },
      { id: 'a', label: 'Field A, marked', bounds, isUsable: true },
    ]);
    expect(document.activeElement).toBe(focused);
    expect(page.getByRole('button', { name: 'Field A, marked' }).element()).toBe(focused);
    expect(page.getByRole('button', { name: 'Field B' }).elements()).toHaveLength(0);
    // When it is gone, the focus stays in the layer.
    layer.update([{ id: 'c', label: 'Field C', bounds, isUsable: true }]);
    expect(document.activeElement).toBe(layer.element);
  });
});

describe('createAccessLayer, when a thing changes', () => {
  it('turns a button into an image and back, between other things', () => {
    const element = mount();
    const layer = createAccessLayer({ label: 'Board', onActivate: () => undefined });
    element.append(layer.element);
    onTestFinished(layer.stop);
    const bounds = { x: 0, y: 0, width: 40, height: 40 };
    const show = (isUsable: boolean) => {
      layer.update([
        { id: 'status', label: 'Status', bounds },
        { id: 'die', label: isUsable ? 'Roll the die' : 'The die shows 4', bounds, isUsable },
        { id: 'piece', label: 'Piece', bounds, isUsable: true },
      ]);
    };
    show(true);
    show(false);
    expect([...layer.element.children].map((child) => child.getAttribute('aria-label'))).toEqual([
      'Status',
      'The die shows 4',
      'Piece',
    ]);
    show(true);
    expect(layer.element.children[1]?.tagName).toBe('BUTTON');
    expect(layer.element.children).toHaveLength(3);
  });

  it('can be updated again while the focused button leaves', () => {
    const element = mount();
    const layer = createAccessLayer({ label: 'Board', onActivate: () => undefined });
    element.append(layer.element);
    onTestFinished(layer.stop);
    const bounds = { x: 0, y: 0, width: 40, height: 40 };
    let ids = ['a', 'b', 'c'];
    const paint = () => {
      layer.update(ids.map((id) => ({ id, label: id, bounds, isUsable: true })));
    };
    // As in a game that marks the focused thing: a button that leaves takes its focus along.
    layer.element.addEventListener('focusout', paint);
    paint();
    const [button] = layer.element.children;
    if (!(button instanceof HTMLElement)) throw new Error('No button');
    button.focus();
    ids = ['b', 'd'];
    paint();
    const labels = [...layer.element.children].map((child) => child.getAttribute('aria-label'));
    expect(labels).toEqual(['b', 'd']);
    expect(document.activeElement).toBe(layer.element);
  });
});
