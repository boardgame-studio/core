import type { GamePresentationModel } from '@boardgame-studio/presentation-contract';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PixiRenderer } from '../../src/index.js';

const model: GamePresentationModel = {
  version: 1,
  revision: 0,
  world: { background: '#336699', children: [] },
  screen: { panels: [] },
};

let target: HTMLElement;

beforeEach(() => {
  target = document.createElement('div');
  target.style.cssText = 'width: 300px; height: 200px';
  document.body.append(target);
});
afterEach(() => {
  target.remove();
});

describe('the life of a renderer', () => {
  it('mounts one canvas with the size of its element', async () => {
    const renderer = new PixiRenderer();
    await renderer.mount(target);
    await renderer.render(model);
    const [canvas] = target.querySelectorAll('canvas');
    expect(target.children).toHaveLength(1);
    expect(canvas?.getBoundingClientRect()).toMatchObject({ width: 300, height: 200 });
    await renderer.destroy();
  });

  it('changes its size', async () => {
    const renderer = new PixiRenderer();
    await renderer.mount(target);
    renderer.resize({ width: 150, height: 80 });
    expect(target.querySelector('canvas')?.getBoundingClientRect()).toMatchObject({
      width: 150,
      height: 80,
    });
    await renderer.destroy();
  });

  it('draws more pixels on a screen with a high density', async () => {
    vi.stubGlobal('devicePixelRatio', 2);
    const renderer = new PixiRenderer();
    await renderer.mount(target);
    const canvas = target.querySelector('canvas');
    expect(canvas).toMatchObject({ width: 600, height: 400 });
    expect(canvas?.getBoundingClientRect()).toMatchObject({ width: 300, height: 200 });
    await renderer.destroy();
    vi.unstubAllGlobals();
  });

  it('follows a change of the pixel density', async () => {
    const screen = new EventTarget();
    vi.stubGlobal('matchMedia', () => screen);
    const setDensity = (density: number) => {
      vi.stubGlobal('devicePixelRatio', density);
      screen.dispatchEvent(new Event('change'));
    };
    const renderer = new PixiRenderer();
    await renderer.mount(target);
    const canvas = target.querySelector('canvas');
    setDensity(2);
    expect(canvas).toMatchObject({ width: 600, height: 400 });
    setDensity(3);
    expect(canvas).toMatchObject({ width: 900, height: 600 });
    await renderer.destroy();
    setDensity(1);
    expect(canvas).toMatchObject({ width: 900, height: 600 });
    vi.unstubAllGlobals();
  });

  it('uses a size that arrives while it mounts', async () => {
    const renderer = new PixiRenderer();
    const mounting = renderer.mount(target);
    renderer.resize({ width: 150, height: 80 });
    await mounting;
    expect(target.querySelector('canvas')?.getBoundingClientRect().width).toBe(150);
    await renderer.destroy();
  });

  it('removes everything from the page', async () => {
    const renderer = new PixiRenderer();
    await renderer.mount(target);
    await renderer.render(model);
    const gl = target.querySelector('canvas')?.getContext('webgl2');
    await renderer.destroy();
    expect(target.childNodes).toHaveLength(0);
    expect(gl?.isContextLost()).toBe(true);
    // A second call is harmless.
    await renderer.destroy();
  });

  it('leaves no canvas when it is destroyed during the mount', async () => {
    const renderer = new PixiRenderer();
    const mounting = renderer.mount(target);
    const destroying = renderer.destroy();
    await Promise.all([mounting, destroying]);
    expect(target.childNodes).toHaveLength(0);
  });

  it('can be destroyed without a mount', async () => {
    await expect(new PixiRenderer().destroy()).resolves.toBeUndefined();
  });

  it('refuses calls in the wrong order', async () => {
    const renderer = new PixiRenderer();
    expect(() => void renderer.render(model)).toThrow('not mounted');
    await renderer.mount(target);
    await expect(renderer.mount(target)).rejects.toThrow('only once');
    await renderer.destroy();
    await expect(renderer.mount(target)).rejects.toThrow('only once');
    expect(() => void renderer.render(model)).toThrow('not mounted');
  });

  it('works next to another renderer', async () => {
    const other = document.createElement('div');
    target.append(other);
    const [first, second] = [new PixiRenderer(), new PixiRenderer()];
    await Promise.all([first.mount(target), second.mount(other)]);
    await first.destroy();
    await second.render(model);
    expect(other.querySelectorAll('canvas')).toHaveLength(1);
    await second.destroy();
  });
});
