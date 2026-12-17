import type { Point } from '@boardgame-studio/presentation-contract';

/** Receives what the pointer does. All points are measured from the corner of the canvas. */
export interface PointerHandler {
  /** The pointer moves without a pressed button, or leaves the canvas. */
  hover(point: Point | null): void;
  /** Says what happens when the pointer moves now. */
  press(point: Point): 'drag' | 'pan' | 'nothing';
  click(point: Point): void;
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

/** A smaller movement is still a click. */
const CLICK_DISTANCE = 6;

/** Turns the events of a pointer into actions. */
export class PointerInput {
  readonly #element: HTMLElement;
  readonly #handler: PointerHandler;
  readonly #controller = new AbortController();
  #press: Press | null = null;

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
    window.addEventListener('keydown', this.#key, { signal });
  }

  destroy(): void {
    this.#controller.abort();
  }

  readonly #down = (event: PointerEvent): void => {
    if (this.#press || event.button !== 0) return;
    const start = this.#getPoint(event);
    const movement = this.#handler.press(start);
    this.#press = { id: event.pointerId, start, movement, last: start, isMoving: false };
    // The movement continues when the pointer leaves the canvas.
    this.#element.setPointerCapture(event.pointerId);
  };

  readonly #move = (event: PointerEvent): void => {
    const point = this.#getPoint(event);
    const press = this.#press;
    if (!press) {
      this.#handler.hover(point);
      return;
    }
    if (press.id !== event.pointerId) return;
    if (!press.isMoving) {
      if (Math.hypot(point.x - press.start.x, point.y - press.start.y) < CLICK_DISTANCE) return;
      press.isMoving = true;
    }
    if (press.movement === 'drag') this.#handler.drag(point);
    if (press.movement === 'pan') {
      this.#handler.panBy(point.x - press.last.x, point.y - press.last.y);
    }
    press.last = point;
  };

  readonly #up = (event: PointerEvent): void => {
    const press = this.#press;
    if (press?.id !== event.pointerId) return;
    this.#press = null;
    const point = this.#getPoint(event);
    if (!press.isMoving) this.#handler.click(point);
    else if (press.movement === 'drag') this.#handler.drop(point);
    else this.#handler.cancel();
    this.#handler.hover(point);
  };

  readonly #cancel = (event: PointerEvent): void => {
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

  #stop(): void {
    this.#press = null;
    this.#handler.cancel();
  }

  #getPoint(event: MouseEvent): Point {
    const { left, top } = this.#element.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }
}
