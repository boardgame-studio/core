/** How far a pointer moves before a press becomes a drag, in pixels. */
const DRAG_DISTANCE = 6;

export interface MoveOptions {
  /** A thing went to a place. The renderer turns this into a command. */
  readonly onMove: (thing: string, place: string) => void;
  /** Says whether a thing can go to a place. The default allows every place. */
  readonly canMove?: (thing: string, place: string) => boolean;
  /** Called when the picked thing changes, for example to show its actions. */
  readonly onPick?: (thing: string | null) => void;
}

export interface Moves {
  /** The thing that is picked, or `null`. */
  readonly picked: string | null;
  /** Picks a thing, or drops the picked one with `null`. */
  readonly pick: (thing: string | null) => void;
  /** Marks the picked thing and its places again, after the renderer has changed the elements. */
  readonly refresh: () => void;
  readonly stop: () => void;
}

interface Drag {
  readonly thing: string;
  readonly element: HTMLElement;
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
  isMoving: boolean;
}

/**
 * Lets a player move things to places in three ways: drag with a mouse or a finger, tap a thing and
 * then a place, or the same with the keyboard. Things are elements with `data-thing`, and places
 * have `data-place`. A thing that is also a place, such as a card on a pile, works too.
 *
 * The listeners are on `root`, so the renderer can replace the elements inside at any time.
 * The picked thing has the class `is-picked`, and each place where it can go has `is-target`.
 */
export function connectMoves(
  root: HTMLElement,
  { onMove, canMove = () => true, onPick }: MoveOptions,
): Moves {
  let picked: string | null = null;
  let drag: Drag | null = null;
  /** A drag may end with a click, which must not pick the thing again. */
  let ignoreClick = false;

  const findThing = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('[data-thing]') : null;
  const findPlace = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>('[data-place]') : null;

  const refresh = () => {
    for (const element of root.querySelectorAll<HTMLElement>('[data-thing]')) {
      const isPicked = element.dataset.thing === picked;
      element.classList.toggle('is-picked', isPicked);
      if (element.tagName === 'BUTTON' || element.getAttribute('role') === 'button') {
        element.setAttribute('aria-pressed', String(isPicked));
      }
    }
    for (const element of root.querySelectorAll<HTMLElement>('[data-place]')) {
      const place = element.dataset.place ?? '';
      element.classList.toggle('is-target', picked !== null && canMove(picked, place));
    }
  };

  const pick = (thing: string | null) => {
    if (thing === picked) return;
    picked = thing;
    refresh();
    onPick?.(thing);
  };

  /** Moves the picked thing to a place, if it can go there. */
  const drop = (place: string): boolean => {
    const thing = picked;
    if (thing === null || !canMove(thing, place)) return false;
    pick(null);
    onMove(thing, place);
    return true;
  };

  const choose = (target: EventTarget | null) => {
    const place = findPlace(target);
    if (picked !== null && place && drop(place.dataset.place ?? '')) return;
    const thing = findThing(target)?.dataset.thing;
    if (thing !== undefined) pick(thing === picked ? null : thing);
  };

  const handleClick = (event: MouseEvent) => {
    if (ignoreClick) {
      ignoreClick = false;
      return;
    }
    if (findThing(event.target) || findPlace(event.target)) choose(event.target);
  };

  const handleKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && picked !== null) {
      pick(null);
      event.preventDefault();
      return;
    }
    if (event.key !== 'Enter' && event.key !== ' ') return;
    // A button gets a click from the browser anyway.
    if (event.target instanceof HTMLButtonElement) return;
    if (!findThing(event.target) && !findPlace(event.target)) return;
    event.preventDefault();
    choose(event.target);
  };

  const handlePointerDown = (event: PointerEvent) => {
    const element = findThing(event.target);
    if (!element || event.button !== 0) return;
    drag = {
      thing: element.dataset.thing ?? '',
      element,
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      isMoving: false,
    };
  };

  const handlePointerMove = (event: PointerEvent) => {
    if (drag?.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (!drag.isMoving) {
      if (Math.hypot(dx, dy) < DRAG_DISTANCE) return;
      drag.isMoving = true;
      drag.element.classList.add('is-dragging');
      drag.element.setPointerCapture(event.pointerId);
      pick(drag.thing);
    }
    drag.element.style.translate = `${String(dx)}px ${String(dy)}px`;
  };

  const handlePointerUp = (event: PointerEvent) => {
    const current = drag;
    if (current?.pointerId !== event.pointerId) return;
    drag = null;
    if (!current.isMoving) return;
    // The browser sends the click of the drag right after this event, or none at all when the
    // renderer replaces the element. Either way, the next tap counts again.
    ignoreClick = true;
    setTimeout(() => {
      ignoreClick = false;
    });
    const { element } = current;
    element.classList.remove('is-dragging');
    element.style.translate = '';
    // The dragged thing is under the pointer, so it must not hide the place.
    const pointerEvents = element.style.pointerEvents;
    element.style.pointerEvents = 'none';
    const below = document.elementFromPoint(event.clientX, event.clientY);
    element.style.pointerEvents = pointerEvents;
    const place = findPlace(below);
    if (!place || !drop(place.dataset.place ?? '')) pick(null);
  };

  const handlePointerCancel = () => {
    if (!drag) return;
    drag.element.classList.remove('is-dragging');
    drag.element.style.translate = '';
    drag = null;
  };

  root.addEventListener('click', handleClick);
  root.addEventListener('keydown', handleKey);
  root.addEventListener('pointerdown', handlePointerDown);
  root.addEventListener('pointermove', handlePointerMove);
  root.addEventListener('pointerup', handlePointerUp);
  root.addEventListener('pointercancel', handlePointerCancel);
  return {
    get picked() {
      return picked;
    },
    pick,
    refresh,
    stop() {
      root.removeEventListener('click', handleClick);
      root.removeEventListener('keydown', handleKey);
      root.removeEventListener('pointerdown', handlePointerDown);
      root.removeEventListener('pointermove', handlePointerMove);
      root.removeEventListener('pointerup', handlePointerUp);
      root.removeEventListener('pointercancel', handlePointerCancel);
    },
  };
}
