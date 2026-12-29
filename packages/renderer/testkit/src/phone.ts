import type { BrowserHost, GameRenderer } from '@boardgame-studio/renderer-protocol';
import { startRenderer, type HarnessOptions, type UpdateInput } from './protocol.js';

/** A small phone, without the bars of the browser. */
const WIDTH = 360;
const HEIGHT = 640;
/** A finger needs this many pixels. */
const SMALLEST_BUTTON = 44;
/** Borders and rounding. */
const TOLERANCE = 1;

const CONTROLS = 'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea';

/**
 * Checks that a player on a small phone can see and use everything: nothing goes over the side,
 * scrolling reaches every text and control, and each button is at least 44 × 44 pixels. The test
 * calls `page.viewport(360, 640)` first, so that the media queries of the client apply too.
 *
 * It reads elements, so it says nothing about what a canvas shows. Rejects with all problems of the
 * first update that has some.
 */
export async function checkPhone<View, Command, Event>(
  renderer: GameRenderer<View, Command, Event, BrowserHost>,
  updates: readonly UpdateInput<View, Command, Event>[],
  options: Omit<HarnessOptions, 'element'> = {},
): Promise<void> {
  if (window.innerWidth !== WIDTH) {
    throw new Error(
      `The page is ${String(window.innerWidth)} pixels wide. Call \`await page.viewport(${String(WIDTH)}, ${String(HEIGHT)})\` before checkPhone.`,
    );
  }
  const box = document.createElement('div');
  // Like a host, the box has a fixed size. With `clip`, no script can scroll it either.
  box.style.cssText = `position: fixed; inset: 0 auto auto 0; width: ${String(WIDTH)}px; height: ${String(HEIGHT)}px; overflow: clip`;
  document.body.append(box);
  try {
    const harness = await startRenderer(renderer, { ...options, element: box });
    try {
      for (const [at, input] of updates.entries()) {
        await harness.update(input);
        const problems = findProblems(box);
        if (problems.length > 0) {
          throw new Error(
            `The client does not fit a phone of ${String(WIDTH)} × ${String(HEIGHT)} pixels (update ${String(at + 1)}). The host gives it a box of a fixed size, so it has to scroll by itself (docs/CLIENTS.md).\n${problems.map((problem) => `- ${problem}`).join('\n')}`,
          );
        }
      }
    } finally {
      await harness.stop();
    }
  } finally {
    box.remove();
  }
}

function findProblems(box: HTMLElement): string[] {
  const problems = new Set<string>();
  for (const element of box.querySelectorAll<HTMLElement>('*')) {
    const isControl = element.matches(CONTROLS);
    if (!isControl && !hasText(element)) continue;
    const { width, height } = element.getBoundingClientRect();
    // Texts for screen readers are one pixel large.
    if (width <= 1 || height <= 1 || !element.checkVisibility({ visibilityProperty: true })) {
      continue;
    }
    const name = describe(element);
    if (element.matches('button, [role="button"]')) {
      if (Math.min(width, height) < SMALLEST_BUTTON - TOLERANCE) {
        problems.add(
          `${name} is ${String(Math.round(width))} × ${String(Math.round(height))} pixels, and needs ${String(SMALLEST_BUTTON)} × ${String(SMALLEST_BUTTON)}.`,
        );
      }
    }
    const missing = reach(element, box);
    if (missing !== null) problems.add(`${name} ${missing}`);
  }
  return [...problems];
}

/** Scrolls to an element as a player can, and says why they do not get there. */
function reach(element: HTMLElement, box: HTMLElement): string | null {
  element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  // A script can scroll what hides its overflow, but a player cannot.
  for (
    let parent = element.parentElement;
    parent && parent !== box;
    parent = parent.parentElement
  ) {
    const { overflowX, overflowY } = getComputedStyle(parent);
    if (overflowY === 'hidden') parent.scrollTop = 0;
    if (overflowX === 'hidden') parent.scrollLeft = 0;
  }
  const { left, right, top, bottom } = element.getBoundingClientRect();
  if (left < -TOLERANCE || right > WIDTH + TOLERANCE) return 'goes over the side.';
  // Something higher than the screen only has to come into view.
  const isHigh = bottom - top > HEIGHT;
  const isInside = isHigh
    ? top < HEIGHT && bottom > 0
    : top >= -TOLERANCE && bottom <= HEIGHT + TOLERANCE;
  return isInside ? null : 'cannot be reached by scrolling.';
}

const hasText = (element: Element): boolean =>
  [...element.childNodes].some(
    (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
  ) && !element.matches('style, script');

function describe(element: Element): string {
  const words = (element.getAttribute('aria-label') ?? element.textContent).trim();
  const text = words.replace(/\s+/g, ' ').slice(0, 40);
  return `<${element.localName}>${text === '' ? '' : ` "${text}"`}`;
}
