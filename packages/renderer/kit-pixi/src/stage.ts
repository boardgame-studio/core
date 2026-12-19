import { autoDetectRenderer, Container, type Renderer } from 'pixi.js';
import { FrameScheduler } from './frame.js';
import type { Size } from './geometry.js';
import { watchPixelDensity } from './pixel-density.js';

export interface StageOptions {
  /** A color such as `#2c3a2e`. Without it, the page shows through. */
  readonly background?: string;
  /** Called after the size of the element has changed, before the next drawing. */
  readonly onResize?: (size: Size) => void;
}

/**
 * Pixi in an element of the page. The canvas fills the element and follows its size and the pixel
 * density of the screen. The stage is drawn only when the renderer asks, at most once in a frame.
 */
export interface PixiStage {
  /** The root of what is drawn. The renderer adds its own containers. */
  readonly stage: Container;
  readonly canvas: HTMLCanvasElement;
  readonly renderer: Renderer;
  /** The size of the element in CSS pixels. */
  readonly size: Size;
  /** Draws the stage in the next frame. */
  readonly redraw: () => void;
  /** Draws the stage now. */
  readonly draw: () => void;
  readonly setBackground: (color: string | undefined) => void;
  /** Removes the canvas and releases what Pixi holds. A second call does nothing. */
  readonly stop: () => void;
}

/** Starts Pixi in an element. The element should have a size, for example the host's element. */
export async function startPixi(
  element: HTMLElement,
  { background, onResize }: StageOptions = {},
): Promise<PixiStage> {
  const measure = (): Size => ({
    width: Math.max(element.clientWidth, 1),
    height: Math.max(element.clientHeight, 1),
  });
  const first = measure();
  const renderer = await autoDetectRenderer({
    preference: 'webgl',
    width: first.width,
    height: first.height,
    antialias: true,
    autoDensity: true,
    resolution: window.devicePixelRatio,
    backgroundAlpha: 0,
    // The kit handles the pointer itself, so that panning and dragging can work together.
    eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
  });
  const stage = new Container();
  const canvas = renderer.canvas;
  canvas.style.display = 'block';
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  element.append(canvas);

  const draw = () => {
    frames.cancel();
    renderer.render(stage);
  };
  const frames = new FrameScheduler(draw);
  const redraw = () => {
    frames.request();
  };
  const setBackground = (color: string | undefined) => {
    renderer.background.color = color ?? '#000000';
    renderer.background.alpha = color === undefined ? 0 : 1;
    redraw();
  };
  setBackground(background);

  let size = first;
  let isStopped = false;
  const resize = () => {
    size = measure();
    renderer.resize(size.width, size.height, window.devicePixelRatio);
    onResize?.(size);
    redraw();
  };
  const observer = new ResizeObserver(() => {
    const next = measure();
    if (next.width !== size.width || next.height !== size.height) resize();
  });
  observer.observe(element);
  const stopWatching = watchPixelDensity(resize);
  canvas.addEventListener('webglcontextrestored', redraw);

  return {
    stage,
    canvas,
    renderer,
    get size() {
      return size;
    },
    redraw,
    draw,
    setBackground,
    stop() {
      if (isStopped) return;
      isStopped = true;
      frames.cancel();
      observer.disconnect();
      stopWatching();
      canvas.removeEventListener('webglcontextrestored', redraw);
      stage.destroy({ children: true });
      renderer.destroy({ removeView: true });
    },
  };
}
