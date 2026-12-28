import { useLayoutEffect, type RefObject } from 'react';

/**
 * Scrolls a list so that its entry with `aria-current` is in view. Only the list moves and never the
 * page. With `null`, it stays where it is.
 */
export function useCurrentInView(
  list: RefObject<HTMLElement | null>,
  revision: number | null,
): void {
  useLayoutEffect(() => {
    const entry = revision === null ? null : list.current?.querySelector('[aria-current]');
    const scroller = entry?.closest('.move-log, [role="tabpanel"]');
    if (!entry || !scroller) return;
    const [box, place] = [scroller.getBoundingClientRect(), entry.getBoundingClientRect()];
    // The search stays over the list.
    const top = box.top + (scroller.querySelector('.search-bar')?.clientHeight ?? 0);
    if (place.top < top) scroller.scrollTop -= top - place.top + 8;
    else if (place.bottom > box.bottom) {
      // Of an entry that is too tall, the start is what matters.
      scroller.scrollTop += Math.min(place.bottom - box.bottom + 8, place.top - top - 8);
    }
  }, [list, revision]);
}
