import type { Point } from './geometry.js';

/**
 * Receives what the pointer does. All points are measured from the corner of the element, in CSS
 * pixels. The renderer finds what is at a point, for example with the camera's `toWorld`.
 */
export interface PointerHandler {
  /** The pointer moves without a pressed button, or leaves the canvas. */
  hover(point: Point | null): void;
  /**
   * Says what happens when the pointer moves now. A finger is not exact, so `tolerance` says how far
   * away a node can be.
   */
  press(point: Point, tolerance: number): 'drag' | 'pan' | 'nothing';
  click(point: Point, tolerance: number): void;
  drag(point: Point): void;
  drop(point: Point): void;
  /** The press or the drag ends without an effect. */
  cancel(): void;
  panBy(x: number, y: number): void;
  zoomBy(factor: number, around: Point): void;
  /** Says whether the board can move at all. */
  canMove(): boolean;
}

interface Press {
  readonly id: number;
  readonly start: Point;
  readonly movement: 'drag' | 'pan' | 'nothing';
  last: Point;
  /** It moved so far that it is not a click. */
  isMoving: boolean;
}

/** Two fingers that move and zoom the board together. */
interface Pinch {
  readonly points: Map<number, Point>;
}

/** In pixels. A finger moves a little during a tap, and covers what it means. */
const PRECISION = {
  fine: { clickDistance: 6, tolerance: 0 },
  finger: { clickDistance: 12, tolerance: 12 },
};

/**
 * Turns the events of a mouse, a pen, or fingers on an element into clicks, drags, and movements of
 * the board, with pinch and wheel zoom. Escape cancels a drag. Returns a function that stops.
 */
export function connectPointer(element: HTMLElement, handler: PointerHandler): () => void {
  const input = new PointerInput(element, handler);
  return () => {
    input.destroy();
  };
}

class PointerInput {
  readonly #element: HTMLElement;
  readonly #handler: PointerHandler;
  readonly #controller = new AbortController();
  #press: Press | null = null;
  #pinch: Pinch | null = null;

  constructor(element: HTMLElement, handler: PointerHandler) {
    this.#element = element;
    this.#handler = handler;
    const { signal } = this.#controller;
    element.addEventListener('pointerdown', this.#down, { signal });
    element.addEventListener('pointermove', this.#move, { signal });
    element.addEventListener('pointerup', this.#up, { signal });
    element.addEventListener('pointercancel', this.#cancel, { signal });
    element.addEventListener('pointerleave', this.#leave, { signal });
    element.addEventListener('wheel', this.#wheel, { signal, passive: false });
    // A long press would open the menu of the browser during a drag.
    element.addEventListener('contextmenu', this.#prevent, { signal });
    // Safari zooms the page with its own events.
    element.addEventListener('gesturestart', this.#prevent, { signal, passive: false });
    // The page must not scroll, zoom, or select text while a finger is on the canvas.
    element.style.touchAction = 'none';
    element.style.userSelect = 'none';
    element.style.setProperty('-webkit-user-select', 'none');
    element.style.setProperty('-webkit-touch-callout', 'none');
    window.addEventListener('keydown', this.#key, { signal });
  }

  destroy(): void {
    this.#controller.abort();
  }

  readonly #down = (event: PointerEvent): void => {
    if (event.button !== 0 || this.#pinch) return;
    const point = this.#getPoint(event);
    // The movement continues when the pointer leaves the canvas.
    this.#element.setPointerCapture(event.pointerId);
    if (this.#press) {
      this.#startPinch(this.#press, event.pointerId, point);
      return;
    }
    const movement = this.#handler.press(point, getPrecision(event).tolerance);
    this.#press = { id: event.pointerId, start: point, movement, last: point, isMoving: false };
  };

  readonly #move = (event: PointerEvent): void => {
    const point = this.#getPoint(event);
    if (this.#pinch?.points.has(event.pointerId)) {
      this.#movePinch(this.#pinch.points, event.pointerId, point);
      return;
    }
    const press = this.#press;
    if (!press) {
      if (!this.#pinch) this.#handler.hover(point);
      return;
    }
    if (press.id !== event.pointerId) return;
    if (!press.isMoving) {
      const distance = getDistance(point, press.start);
      if (distance < getPrecision(event).clickDistance) return;
      press.isMoving = true;
    }
    if (press.movement === 'drag') this.#handler.drag(point);
    if (press.movement === 'pan') {
      this.#handler.panBy(point.x - press.last.x, point.y - press.last.y);
    }
    press.last = point;
  };

  readonly #up = (event: PointerEvent): void => {
    if (this.#endPinch(event.pointerId)) return;
    const press = this.#press;
    if (press?.id !== event.pointerId) return;
    this.#press = null;
    const point = this.#getPoint(event);
    if (!press.isMoving) this.#handler.click(point, getPrecision(event).tolerance);
    else if (press.movement === 'drag') this.#handler.drop(point);
    else this.#handler.cancel();
    // A finger that is gone does not point at anything.
    this.#handler.hover(event.pointerType === 'touch' ? null : point);
  };

  readonly #cancel = (event: PointerEvent): void => {
    if (this.#endPinch(event.pointerId)) return;
    if (this.#press?.id === event.pointerId) this.#stop();
  };

  readonly #leave = (): void => {
    if (!this.#press) this.#handler.hover(null);
  };

  readonly #key = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && this.#press) this.#stop();
  };

  readonly #wheel = (event: WheelEvent): void => {
    // The page can scroll when the board cannot move.
    if (!this.#handler.canMove()) return;
    event.preventDefault();
    // Some browsers count lines or pages instead of pixels.
    const unit = [1, 20, 400][event.deltaMode] ?? 1;
    // Browsers report a pinch on a trackpad as a wheel with the control key, and small steps.
    const speed = event.ctrlKey ? 0.01 : 0.002;
    this.#handler.zoomBy(Math.exp(-event.deltaY * unit * speed), this.#getPoint(event));
  };

  readonly #prevent = (event: Event): void => {
    event.preventDefault();
  };

  /** A second finger ends what the first one did. It is never a click or a drop. */
  #startPinch(press: Press, id: number, point: Point): void {
    this.#stop();
    this.#pinch = {
      points: new Map([
        [press.id, press.last],
        [id, point],
      ]),
    };
  }

  #movePinch(points: Map<number, Point>, id: number, point: Point): void {
    const [a = point, b = point] = points.values();
    const distance = getDistance(a, b);
    const middle = getMiddle(a, b);
    points.set(id, point);
    const [c = point, d = point] = points.values();
    const newMiddle = getMiddle(c, d);
    this.#handler.panBy(newMiddle.x - middle.x, newMiddle.y - middle.y);
    // Fingers that touch each other have no useful distance.
    if (distance > 10) this.#handler.zoomBy(getDistance(c, d) / distance, newMiddle);
  }

  /** Returns `false` when the finger does not belong to a pinch. */
  #endPinch(id: number): boolean {
    const rest = this.#pinch && [...this.#pinch.points].find(([other]) => other !== id);
    if (!rest || !this.#pinch?.points.has(id)) return false;
    this.#pinch = null;
    // The other finger can continue to move the board.
    const [otherId, point] = rest;
    this.#press = { id: otherId, start: point, movement: 'pan', last: point, isMoving: true };
    return true;
  }

  #stop(): void {
    this.#press = null;
    this.#handler.cancel();
  }

  #getPoint(event: MouseEvent): Point {
    const { left, top } = this.#element.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }
}

function getPrecision({ pointerType }: PointerEvent): (typeof PRECISION)['fine'] {
  return pointerType === 'touch' ? PRECISION.finger : PRECISION.fine;
}

function getDistance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function getMiddle(a: Point, b: Point): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
