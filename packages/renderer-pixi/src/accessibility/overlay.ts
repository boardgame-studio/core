import type {
  GamePresentationModel,
  InteractionIntent,
  Point,
  Rectangle,
} from '@boardgame-studio/presentation-contract';
import { findNode } from '@boardgame-studio/presentation-contract';
import { findInDirection, findNearest, getCenter } from './navigation.js';
import { describeModel, type AccessibleItem } from './outline.js';

export interface AccessibilityOverlayOptions {
  /** Names the game for screen readers. */
  readonly label: string;
  /** Returns where a node is on the screen now. */
  readonly getBounds: (id: string) => Rectangle | null;
  readonly emit: (intent: InteractionIntent) => void;
  /** Shows where the carried node can go, or `null` when nothing is carried. */
  readonly showTargets: (ids: readonly string[] | null) => void;
  /** Moves the board, so that the player sees this point. */
  readonly reveal: (point: Point) => void;
  readonly zoom: (key: '+' | '-' | '0') => void;
}

const HINTS = {
  carry: 'Press Space to carry it.',
  drop: 'Press Enter to put it here, or Escape to stop.',
};

/**
 * Invisible elements of the page above the canvas, one for each node with a meaning.
 *
 * The browser and screen readers know only elements, not the content of a canvas. These elements
 * give them something to read and to focus.
 */
export class AccessibilityOverlay {
  readonly element = document.createElement('div');
  readonly #options: AccessibilityOverlayOptions;
  readonly #elements = new Map<string, HTMLElement>();
  #items = new Map<string, AccessibleItem>();
  #model: GamePresentationModel | null = null;
  #carried: string | null = null;
  /** The last place with the focus, to continue from there when its node is gone. */
  #lastFocus: Point | null = null;

  constructor(options: AccessibilityOverlayOptions) {
    this.#options = options;
    this.element.setAttribute('role', 'group');
    this.element.setAttribute('aria-label', options.label);
    this.element.tabIndex = -1;
    // The pointer uses the canvas below. With `hidden` instead of `clip`, the browser would scroll to
    // a focused element outside of the screen.
    this.element.style.cssText =
      'position: absolute; inset: 0; overflow: clip; pointer-events: none; outline: none';
    this.element.addEventListener('keydown', this.#key);
    this.element.addEventListener('click', this.#click);
    this.element.addEventListener('focusin', this.#focusIn);
    this.element.addEventListener('focusout', this.#focusOut);
  }

  update(model: GamePresentationModel): void {
    this.#model = model;
    if (this.#carried !== null && this.#getTargets().length === 0) this.#setCarried(null);
    this.#refresh();
  }

  /** Call it when the camera or the size of the screen has changed. */
  place(): void {
    for (const [id, element] of this.#elements) {
      const bounds = this.#options.getBounds(id);
      if (!bounds) continue;
      element.style.left = `${bounds.x}px`;
      element.style.top = `${bounds.y}px`;
      element.style.width = `${bounds.width}px`;
      element.style.height = `${bounds.height}px`;
    }
  }

  destroy(): void {
    this.element.remove();
  }

  #refresh(): void {
    if (!this.#model) return;
    const hadFocus = this.element.contains(document.activeElement);
    const focused = hadFocus ? this.#getFocusedId() : null;

    const items = describeModel(this.#model, new Set(this.#getTargets()));
    this.#items = new Map(flatten(items).map((item) => [item.id, item]));
    for (const [id, element] of this.#elements) {
      const item = this.#items.get(id);
      if (item && element.dataset.role === item.role) continue;
      element.remove();
      this.#elements.delete(id);
    }
    this.#arrange(this.element, items);
    this.place();
    if (hadFocus) this.#restoreFocus(focused);
  }

  #arrange(parent: HTMLElement, items: readonly AccessibleItem[]): void {
    let position = parent.firstChild;
    for (const item of items) {
      const element = this.#elements.get(item.id) ?? createElement(item);
      this.#elements.set(item.id, element);
      this.#describe(element, item);
      // Moving an element takes its focus away, so elements in the right place stay.
      if (element === position) position = position.nextSibling;
      else parent.insertBefore(element, position);
      this.#arrange(element, item.children);
    }
  }

  #describe(element: HTMLElement, item: AccessibleItem): void {
    if (item.role === 'text') {
      if (element.textContent !== item.label) element.textContent = item.label;
      return;
    }
    element.setAttribute('aria-label', item.label);
    if (item.role !== 'button') return;
    // A disabled button stays readable, but cannot get the focus.
    element.tabIndex = item.isDisabled ? -1 : 0;
    setAttribute(element, 'aria-disabled', item.isDisabled ? 'true' : null);
    setAttribute(element, 'aria-pressed', item.isSelected === null ? null : `${item.isSelected}`);
    const isTarget = this.#carried !== null && this.#getTargets().includes(item.id);
    const hint = isTarget ? HINTS.drop : item.canDrag && !item.isDisabled ? HINTS.carry : null;
    setAttribute(element, 'aria-description', hint);
  }

  /** Keeps the focus close to where it was when its node is gone or cannot be used any more. */
  #restoreFocus(id: string | null): void {
    if (id !== null && this.#isUsable(id)) {
      this.#focus(id);
      return;
    }
    const next = this.#lastFocus && findNearest(this.#lastFocus, this.#getPlaces());
    // Without anything to use, the game keeps the focus and waits for the next model.
    if (next === null) this.element.focus({ preventScroll: true });
    else this.#focus(next);
  }

  #focus(id: string): void {
    const element = this.#elements.get(id);
    if (element && element !== document.activeElement) element.focus({ preventScroll: true });
  }

  #getFocusedId(): string | null {
    const { activeElement } = document;
    return activeElement instanceof HTMLElement ? (activeElement.dataset.node ?? null) : null;
  }

  #isUsable(id: string): boolean {
    const item = this.#items.get(id);
    return item?.role === 'button' && !item.isDisabled;
  }

  /** The places of all nodes that can have the focus now. */
  #getPlaces(): Map<string, Rectangle> {
    const places = new Map<string, Rectangle>();
    for (const id of this.#items.keys()) {
      // While something is carried, the arrow keys move between its targets.
      if (!this.#isUsable(id) || (this.#carried !== null && !this.#getTargets().includes(id))) {
        continue;
      }
      const bounds = this.#options.getBounds(id);
      if (bounds) places.set(id, bounds);
    }
    return places;
  }

  #getTargets(): readonly string[] {
    const node =
      this.#carried === null ? null : this.#model && findNode(this.#model, this.#carried);
    return node?.interaction?.disabled ? [] : (node?.interaction?.drag?.targets ?? []);
  }

  #setCarried(id: string | null): void {
    this.#carried = id;
    this.#options.showTargets(id === null ? null : this.#getTargets());
  }

  #carry(id: string): void {
    this.#setCarried(id);
    this.#refresh();
    const [first] = this.#getPlaces().keys();
    if (first !== undefined) this.#focus(first);
  }

  #stopCarrying(): void {
    const id = this.#carried;
    this.#setCarried(null);
    this.#refresh();
    if (id !== null) this.#focus(id);
  }

  /** A click comes from Enter, from Space, or from a screen reader. */
  readonly #click = (event: MouseEvent): void => {
    const element = event.target instanceof HTMLElement ? event.target : null;
    const id = element?.dataset.node;
    if (id === undefined || !this.#isUsable(id)) return;
    const carried = this.#carried;
    if (carried !== null) {
      if (!this.#getTargets().includes(id)) return;
      this.#setCarried(null);
      this.#options.emit({ type: 'drag-end', nodeId: carried, targetId: id });
      this.#refresh();
      return;
    }
    const item = this.#items.get(id);
    if (!item?.canClick) this.#carry(id);
    else this.#options.emit({ type: item.isSelected === null ? 'activate' : 'select', nodeId: id });
  };

  readonly #key = (event: KeyboardEvent): void => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (this.#handleKey(event.key)) event.preventDefault();
  };

  #handleKey(key: string): boolean {
    const id = this.#getFocusedId();
    switch (key) {
      case '+':
      case '-':
      case '0':
        this.#options.zoom(key);
        return true;
      case 'Escape':
        if (this.#carried === null) return false;
        this.#stopCarrying();
        return true;
      case ' ': {
        const item = id === null ? undefined : this.#items.get(id);
        if (!item?.canDrag || item.isDisabled || this.#carried !== null) return false;
        this.#carry(item.id);
        return true;
      }
      default: {
        if (!key.startsWith('Arrow')) return false;
        const places = this.#getPlaces();
        const from = id === null ? null : this.#options.getBounds(id);
        const next = from ? findInDirection(key, from, places) : places.keys().next().value;
        if (next) this.#focus(next);
        return true;
      }
    }
  }

  readonly #focusIn = (event: FocusEvent): void => {
    const element = event.target;
    const id = element instanceof HTMLElement ? element.dataset.node : undefined;
    if (!(element instanceof HTMLElement) || id === undefined) return;
    const bounds = this.#options.getBounds(id);
    if (bounds) {
      this.#lastFocus = getCenter(bounds);
      this.#options.reveal(this.#lastFocus);
    }
    if (!element.matches(':focus-visible')) return;
    // Light and dark, so that it is visible on every color.
    element.style.outline = '3px solid #ffffff';
    element.style.boxShadow = '0 0 0 6px #1a56db, inset 0 0 0 2px #1a56db';
  };

  readonly #focusOut = (event: FocusEvent): void => {
    if (!(event.target instanceof HTMLElement)) return;
    event.target.style.outline = 'none';
    event.target.style.boxShadow = 'none';
  };
}

function flatten(items: readonly AccessibleItem[]): AccessibleItem[] {
  return items.flatMap((item) => [item, ...flatten(item.children)]);
}

function createElement({ id, role }: AccessibleItem): HTMLElement {
  const element = document.createElement(role === 'button' ? 'button' : 'div');
  element.dataset.node = id;
  element.dataset.role = role;
  // The positions of all elements are measured from the canvas, also inside a group.
  element.style.cssText =
    role === 'group'
      ? 'display: contents'
      : 'position: absolute; box-sizing: border-box; margin: 0; padding: 0; border: 0; border-radius: 6px; background: none; color: transparent; font-size: 1px; overflow: hidden; outline: none';
  if (element instanceof HTMLButtonElement) element.type = 'button';
  else if (role === 'image') element.setAttribute('role', 'img');
  else if (role === 'group') element.setAttribute('role', 'group');
  // Screen readers read a text again when it changes, such as whose turn it is.
  else element.setAttribute('aria-live', 'polite');
  return element;
}

function setAttribute(element: HTMLElement, name: string, value: string | null): void {
  if (value === null) element.removeAttribute(name);
  else element.setAttribute(name, value);
}
