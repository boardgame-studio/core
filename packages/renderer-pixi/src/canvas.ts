import type { Size } from '@boardgame-studio/presentation-contract';
import { autoDetectRenderer, Container, type Renderer } from 'pixi.js';
import { FrameScheduler } from './frame.js';
import { watchPixelDensity } from './pixel-density.js';
import { FrameTimes } from './stats.js';

/** A canvas in an element of the page, and everything that PixiJS needs to draw on it. */
export class Canvas {
  readonly stage = new Container();
  readonly frameTimes = new FrameTimes();
  readonly #renderer: Renderer;
  readonly #frames: FrameScheduler;
  readonly #stopWatching: () => void;

  private constructor(renderer: Renderer) {
    this.#renderer = renderer;
    this.#frames = new FrameScheduler(() => {
      this.draw();
    });
    this.#stopWatching = watchPixelDensity(() => {
      this.resize(this.size);
    });
    this.element.addEventListener('webglcontextrestored', this.#redraw);
  }

  static async create({ width, height }: Size): Promise<Canvas> {
    const renderer = await autoDetectRenderer({
      preference: 'webgl',
      width,
      height,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio,
      backgroundAlpha: 0,
      // This package handles the pointer itself, so that panning and dragging can work together.
      eventFeatures: { move: false, globalMove: false, click: false, wheel: false },
    });
    const canvas = new Canvas(renderer);
    canvas.element.style.display = 'block';
    return canvas;
  }

  get element(): HTMLCanvasElement {
    return this.#renderer.canvas;
  }

  get size(): Size {
    const { width, height } = this.#renderer.screen;
    return { width, height };
  }

  /** The number of images and texts in the memory of the graphics card. */
  get textureCount(): number {
    const { texture } = this.#renderer;
    // PixiJS has nothing in its place yet.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    return 'managedTextures' in texture ? texture.managedTextures.length : 0;
  }

  /** Draws the stage in the next frame. */
  redraw(): void {
    this.#frames.request();
  }

  /** Draws the stage now. Call it only once in a frame. */
  draw(): void {
    this.#frames.cancel();
    this.frameTimes.measure(() => {
      this.#renderer.render(this.stage);
    });
  }

  setBackground(color: string | undefined): void {
    this.#renderer.background.color = color ?? '#000000';
    this.#renderer.background.alpha = color === undefined ? 0 : 1;
    this.redraw();
  }

  resize({ width, height }: Size): void {
    this.#renderer.resize(width, height, window.devicePixelRatio);
    this.redraw();
  }

  destroy(): void {
    this.#frames.cancel();
    this.#stopWatching();
    this.element.removeEventListener('webglcontextrestored', this.#redraw);
    this.stage.destroy({ children: true });
    this.#renderer.destroy({ removeView: true });
  }

  readonly #redraw = (): void => {
    this.redraw();
  };
}
