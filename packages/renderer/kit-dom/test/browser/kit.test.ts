import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import {
  addStyles,
  connectMoves,
  createAnnouncer,
  createImage,
  createPanel,
  h,
  KIT_STYLES,
  waitForTransitions,
} from '../../src/index.js';

/** Adds an element to the page until the end of the test. */
function mount<Element extends HTMLElement>(element: Element): Element {
  document.body.append(element);
  onTestFinished(() => {
    element.remove();
  });
  return element;
}

/**
 * Two gems and two places, where the ruby cannot go to the bag. `afterMove` runs after each move,
 * as a renderer that draws the board again.
 */
function createBoard(afterMove: (root: HTMLElement) => void = () => undefined) {
  const root = mount(
    h(
      'div',
      { style: 'display: flex; gap: 40px; padding: 20px' },
      h('button', { 'data-thing': 'ruby', style: 'width: 60px; height: 60px' }, 'Ruby'),
      h('button', { 'data-thing': 'pearl', style: 'width: 60px; height: 60px' }, 'Pearl'),
      h('div', { 'data-place': 'hand', tabindex: 0, style: 'width: 100px; height: 100px' }, 'Hand'),
      h('div', { 'data-place': 'bag', tabindex: 0, style: 'width: 100px; height: 100px' }, 'Bag'),
    ),
  );
  addStyles(root, KIT_STYLES);
  const moves: string[] = [];
  const picks: (string | null)[] = [];
  const controller = connectMoves(root, {
    onMove: (thing, place) => {
      moves.push(`${thing} to ${place}`);
      afterMove(root);
    },
    canMove: (thing, place) => !(thing === 'ruby' && place === 'bag'),
    onPick: (thing) => picks.push(thing),
  });
  onTestFinished(() => {
    controller.stop();
  });
  const find = (selector: string) => {
    const element = root.querySelector<HTMLElement>(selector);
    if (!element) throw new Error(`There is no ${selector}.`);
    return element;
  };
  return { root, moves, picks, controller, find };
}

describe('connectMoves', () => {
  it('moves a thing with a tap and then a tap on a place', async () => {
    const { moves, picks, find } = createBoard();
    await userEvent.click(find('[data-thing="ruby"]'));
    expect(find('[data-thing="ruby"]').getAttribute('aria-pressed')).toBe('true');
    expect(find('[data-place="hand"]').classList.contains('is-target')).toBe(true);
    expect(find('[data-place="bag"]').classList.contains('is-target')).toBe(false);
    // A place where the thing cannot go does nothing.
    await userEvent.click(find('[data-place="bag"]'));
    expect(moves).toEqual([]);
    await userEvent.click(find('[data-place="hand"]'));
    expect(moves).toEqual(['ruby to hand']);
    expect(picks).toEqual(['ruby', null]);
    expect(find('[data-place="hand"]').classList.contains('is-target')).toBe(false);
  });

  it('picks another thing, or drops the picked one', async () => {
    const { controller, find } = createBoard();
    await userEvent.click(find('[data-thing="ruby"]'));
    await userEvent.click(find('[data-thing="pearl"]'));
    expect(controller.picked).toBe('pearl');
    await userEvent.click(find('[data-thing="pearl"]'));
    expect(controller.picked).toBeNull();
  });

  it('works with the keyboard', async () => {
    const { moves, controller, find } = createBoard();
    find('[data-thing="pearl"]').focus();
    await userEvent.keyboard('{Enter}');
    expect(controller.picked).toBe('pearl');
    await userEvent.keyboard('{Escape}');
    expect(controller.picked).toBeNull();
    await userEvent.keyboard('{Enter}');
    find('[data-place="bag"]').focus();
    await userEvent.keyboard(' ');
    expect(moves).toEqual(['pearl to bag']);
  });

  it('moves a thing that is dragged to a place', async () => {
    const { moves, controller, find } = createBoard();
    await userEvent.dragAndDrop(find('[data-thing="pearl"]'), find('[data-place="hand"]'));
    expect(moves).toEqual(['pearl to hand']);
    expect(controller.picked).toBeNull();
    expect(find('[data-thing="pearl"]').style.translate).toBe('');
    // A drop outside of a place moves nothing.
    await userEvent.dragAndDrop(find('[data-thing="ruby"]'), find('[data-place="bag"]'));
    expect(moves).toEqual(['pearl to hand']);
  });

  it('takes the next tap after a drag whose element the renderer replaced', async () => {
    const { moves, controller, find } = createBoard((root) => {
      // The renderer draws the moved thing again, so the browser sends no click for the drag.
      for (const element of root.querySelectorAll('[data-thing]')) {
        element.replaceWith(element.cloneNode(true));
      }
    });
    await userEvent.dragAndDrop(find('[data-thing="pearl"]'), find('[data-place="hand"]'));
    expect(moves).toEqual(['pearl to hand']);
    await userEvent.click(find('[data-thing="ruby"]'));
    expect(controller.picked).toBe('ruby');
  });

  it('keeps the marks after the renderer replaces the elements', async () => {
    const { root, controller, find } = createBoard();
    await userEvent.click(find('[data-thing="ruby"]'));
    const fresh = h('button', { 'data-thing': 'ruby' }, 'Ruby');
    find('[data-thing="ruby"]').replaceWith(fresh);
    controller.refresh();
    expect(fresh.classList.contains('is-picked')).toBe(true);
    expect(root.querySelectorAll('.is-target')).toHaveLength(1);
  });
});

describe('createPanel', () => {
  it('opens and closes, and stays open on a wide screen', async () => {
    await page.viewport(600, 700);
    const panel = createPanel({ title: 'Your gems', keepOpenWhen: '(min-width: 900px)' });
    onTestFinished(() => {
      panel.stop();
    });
    mount(panel.element);
    panel.show(h('p', {}, '3 rubies'), null, 2);
    expect(panel.element.open).toBe(false);
    await userEvent.click(page.getByText('Your gems'));
    await expect.element(page.getByText('3 rubies')).toBeVisible();

    await page.viewport(1200, 700);
    await expect.poll(() => panel.element.classList.contains('is-pinned')).toBe(true);
    await userEvent.click(page.getByText('Your gems'));
    await expect.poll(() => panel.element.open).toBe(true);

    await page.viewport(600, 700);
    await expect.poll(() => panel.element.classList.contains('is-pinned')).toBe(false);
    await userEvent.click(page.getByText('Your gems'));
    await expect.poll(() => panel.element.open).toBe(false);
  });
});

describe('createImage', () => {
  it('shows an asset, or its text when it is missing', () => {
    const missing: string[] = [];
    const image = createImage({ ruby: '/ruby.svg' }, 'ruby', { alt: 'Ruby' });
    expect(image).toBeInstanceOf(HTMLImageElement);
    expect(image.getAttribute('alt')).toBe('Ruby');
    const text = createImage({}, 'pearl', { alt: 'Pearl', onMissing: (id) => missing.push(id) });
    expect(text.textContent).toBe('Pearl');
    expect(text.getAttribute('role')).toBe('img');
    expect(missing).toEqual(['pearl']);
  });
});

describe('createAnnouncer', () => {
  it('tells screen readers what happened, also the same sentence twice', async () => {
    const { element, announce } = createAnnouncer();
    mount(element);
    announce('Ana took three gems');
    await expect.element(page.getByRole('status')).toHaveTextContent('Ana took three gems');
    announce('Ana took three gems');
    expect(element.textContent).toBe('');
    await expect.element(page.getByRole('status')).toHaveTextContent('Ana took three gems');
  });
});

describe('waitForTransitions', () => {
  it('waits for the end of a transition, and not longer than the timeout', async () => {
    const box = mount(h('div', { style: 'width: 10px; height: 10px; transition: width 300ms' }));
    expect(box.getAnimations()).toHaveLength(0);
    await waitForTransitions(box);
    box.style.width = '100px';
    const started = performance.now();
    await waitForTransitions(box);
    expect(performance.now() - started).toBeGreaterThan(200);

    box.style.transition = 'width 10s';
    box.style.width = '10px';
    const again = performance.now();
    await waitForTransitions(box, 100);
    expect(performance.now() - again).toBeLessThan(2000);
  });
});
