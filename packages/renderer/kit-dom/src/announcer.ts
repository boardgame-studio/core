import { h } from './element.js';

/** Hidden from the eyes, but read by screen readers. */
const HIDDEN =
  'position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap;';

export interface Announcer {
  readonly element: HTMLElement;
  /** Says a sentence to screen readers, such as "Ana took three gems". */
  readonly announce: (text: string) => void;
}

/** A place for announcements, for players who use a screen reader. Add `element` to the page. */
export function createAnnouncer(): Announcer {
  const element = h('div', { role: 'status', 'aria-live': 'polite', style: HIDDEN });
  return {
    element,
    announce: (text) => {
      // The same sentence twice must be read twice.
      element.textContent = '';
      queueMicrotask(() => {
        element.textContent = text;
      });
    },
  };
}
