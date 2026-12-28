import { useLayoutEffect, useRef, type RefObject } from 'react';

const scrollerOf = (element: Element | null | undefined) =>
  element?.closest('.move-log, [role="tabpanel"]') ?? null;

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
    const scroller = scrollerOf(entry);
    if (!entry || !scroller) return;
    const [box, place] = [scroller.getBoundingClientRect(), entry.getBoundingClientRect()];
    // The search stays over the list, except in a narrow window.
    const search = scroller.querySelector('.search-bar');
    const isOver = search && getComputedStyle(search).position === 'sticky';
    const top = box.top + (isOver ? search.clientHeight : 0);
    if (place.top < top) scroller.scrollTop -= top - place.top + 8;
    else if (place.bottom > box.bottom) {
      // Of an entry that is too tall, the start is what matters.
      scroller.scrollTop += Math.min(place.bottom - box.bottom + 8, place.top - top - 8);
    }
  }, [list, revision]);
}

/**
 * Keeps the end of a list in view when a new entry comes, unless the developer has scrolled back.
 * `last` is the last entry, or `null` for a list that stays where it is.
 */
export function useEndInView(
  list: RefObject<HTMLElement | null>,
  last: number | null | undefined,
): void {
  /** Whether the list showed its end before the last change. */
  const follows = useRef(true);
  useLayoutEffect(() => {
    const scroller = scrollerOf(list.current);
    if (!scroller || last === null) return;
    if (follows.current) scroller.scrollTop = scroller.scrollHeight;
    const look = () => {
      const { scrollTop, scrollHeight, clientHeight } = scroller;
      follows.current = scrollHeight - scrollTop - clientHeight < 24;
    };
    scroller.addEventListener('scroll', look);
    return () => {
      scroller.removeEventListener('scroll', look);
    };
  }, [list, last]);
}
