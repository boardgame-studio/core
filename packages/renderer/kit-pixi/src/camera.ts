import type { Insets, Point, Rectangle, Size } from './geometry.js';

/** What the camera shows: the board, the free space at the edges, and how far it may zoom. */
export interface CameraFrame {
  /** The board in the units of the renderer. The camera shows all of it at zoom 1. */
  readonly bounds: Rectangle;
  readonly insets?: Insets;
  /** How far the player may zoom in. The default is 4, and 1 keeps the board still. */
  readonly maxZoom?: number;
  /** When it changes, the camera shows the whole board again, for example at a new battle. */
  readonly resetKey?: string | number;
}

/** Where the world is on the screen: first scaled, and then moved. */
export interface CameraView {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
}

const DEFAULT_MAX_ZOOM = 4;

/**
 * Decides which part of the board is on the screen. Put the board's container at `view`.
 *
 * The position belongs to the player. It stays the same when the frame or the size of the screen
 * changes, unless the frame asks for a reset.
 */
export class Camera {
  #frame: CameraFrame | null = null;
  #screen: Size = { width: 1, height: 1 };
  /** The point of the world in the middle of the free part of the screen. */
  #center: Point = { x: 0, y: 0 };
  /** 1 shows the whole board. */
  #zoom = 1;

  /** Without a frame, the world does not move. */
  update(frame: CameraFrame | null, screen: Size): void {
    const isReset = !this.#frame || !frame || this.#frame.resetKey !== frame.resetKey;
    this.#frame = frame;
    this.#screen = screen;
    if (isReset) this.fit();
    else this.#set(this.#zoom, this.#center);
  }

  get canMove(): boolean {
    return this.#maxZoom > 1;
  }

  get view(): CameraView {
    if (!this.#frame) return { x: 0, y: 0, scale: 1 };
    const { middle } = this.#getFreePart();
    const scale = this.#getScale(this.#zoom);
    return {
      scale,
      x: middle.x - this.#center.x * scale,
      y: middle.y - this.#center.y * scale,
    };
  }

  /** Shows the whole board. */
  fit(): void {
    if (this.#frame) this.#set(1, getMiddle(this.#frame));
  }

  /** Moves the board by a distance on the screen. */
  panBy(x: number, y: number): void {
    const scale = this.#getScale(this.#zoom);
    this.#set(this.#zoom, { x: this.#center.x - x / scale, y: this.#center.y - y / scale });
  }

  /** Makes the board larger or smaller, while the given point of the screen stays in its place. */
  zoomBy(factor: number, around: Point): void {
    const fixed = this.toWorld(around);
    const { middle } = this.#getFreePart();
    const zoom = Math.min(Math.max(this.#zoom * factor, 1), this.#maxZoom);
    const scale = this.#getScale(zoom);
    this.#set(zoom, {
      x: fixed.x + (middle.x - around.x) / scale,
      y: fixed.y + (middle.y - around.y) / scale,
    });
  }

  /** Moves the board when a point is outside of the free part of the screen. */
  reveal(point: Point): void {
    const { width, height, middle } = this.#getFreePart();
    const isVisible =
      Math.abs(point.x - middle.x) < width / 2 && Math.abs(point.y - middle.y) < height / 2;
    if (!isVisible) this.panBy(middle.x - point.x, middle.y - point.y);
  }

  /** The middle of the free part of the screen. */
  get middle(): Point {
    return this.#getFreePart().middle;
  }

  toWorld(point: Point): Point {
    const { x, y, scale } = this.view;
    return { x: (point.x - x) / scale, y: (point.y - y) / scale };
  }

  toScreen(point: Point): Point {
    const { x, y, scale } = this.view;
    return { x: point.x * scale + x, y: point.y * scale + y };
  }

  get #maxZoom(): number {
    return this.#frame ? Math.max(this.#frame.maxZoom ?? DEFAULT_MAX_ZOOM, 1) : 1;
  }

  #getScale(zoom: number): number {
    if (!this.#frame) return 1;
    const { width, height } = this.#getFreePart();
    const { bounds } = this.#frame;
    return Math.min(width / bounds.width, height / bounds.height) * zoom;
  }

  #getFreePart(): Size & { readonly middle: Point } {
    const { top = 0, right = 0, bottom = 0, left = 0 } = this.#frame?.insets ?? {};
    // On a very small screen, the insets can leave no room.
    const width = Math.max(this.#screen.width - left - right, 1);
    const height = Math.max(this.#screen.height - top - bottom, 1);
    return { width, height, middle: { x: left + width / 2, y: top + height / 2 } };
  }

  /** Keeps the board inside its limits, and in the middle of a side where all of it is visible. */
  #set(zoom: number, center: Point): void {
    if (!this.#frame) return;
    this.#zoom = Math.min(zoom, this.#maxZoom);
    const { bounds } = this.#frame;
    const { width, height } = this.#getFreePart();
    const scale = this.#getScale(this.#zoom);
    const middle = getMiddle(this.#frame);
    const clamp = (value: number, start: number, length: number, visible: number, rest: number) =>
      length <= visible
        ? rest
        : Math.min(Math.max(value, start + visible / 2), start + length - visible / 2);
    this.#center = {
      x: clamp(center.x, bounds.x, bounds.width, width / scale, middle.x),
      y: clamp(center.y, bounds.y, bounds.height, height / scale, middle.y),
    };
  }
}

function getMiddle({ bounds }: CameraFrame): Point {
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}
