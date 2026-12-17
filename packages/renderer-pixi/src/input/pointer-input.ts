import type { Point } from '@boardgame-studio/presentation-contract';

export interface PointerHandler {
  panBy(x: number, y: number): void;
  zoomBy(factor: number, around: Point): void;
  canMove(): boolean;
}

/** A smaller movement is still a click. */
const DRAG_DISTANCE = 6;

/** Turns the events of a mouse into actions. */
export class PointerInput {
  readonly #element: HTMLElement;
  readonly #handler: PointerHandler;
  readonly #controller = new AbortController();
  #press: { readonly id: number; last: Point; isPanning: boolean } | null = null;

  constructor(element: HTMLElement, handler: PointerHandler) {
    this.#element = element;
    this.#handler = handler;
    const { signal } = this.#controller;
    element.addEventListener('pointerdown', this.#down, { signal });
    element.addEventListener('pointermove', this.#move, { signal });
    element.addEventListener('pointerup', this.#end, { signal });
    element.addEventListener('pointercancel', this.#end, { signal });
    element.addEventListener('wheel', this.#wheel, { signal, passive: false });
  }

  destroy(): void {
    this.#controller.abort();
  }

  readonly #down = (event: PointerEvent): void => {
    if (this.#press || event.button !== 0) return;
    this.#press = { id: event.pointerId, last: this.#getPoint(event), isPanning: false };
  };

  readonly #move = (event: PointerEvent): void => {
    const press = this.#press;
    if (press?.id !== event.pointerId) return;
    const point = this.#getPoint(event);
    const [x, y] = [point.x - press.last.x, point.y - press.last.y];
    if (!press.isPanning) {
      if (Math.hypot(x, y) < DRAG_DISTANCE) return;
      press.isPanning = true;
      // The movement continues when the pointer leaves the canvas.
      this.#element.setPointerCapture(event.pointerId);
    }
    press.last = point;
    this.#handler.panBy(x, y);
  };

  readonly #end = (event: PointerEvent): void => {
    if (this.#press?.id === event.pointerId) this.#press = null;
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

  #getPoint(event: MouseEvent): Point {
    const { left, top } = this.#element.getBoundingClientRect();
    return { x: event.clientX - left, y: event.clientY - top };
  }
}
