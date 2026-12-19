import { h } from './element.js';

/**
 * An image of the game by its asset ID. A missing asset becomes its text, and `onMissing` learns
 * about it, so that the developer can see it.
 */
export function createImage(
  assets: Readonly<Record<string, string>>,
  id: string,
  { alt, onMissing }: { readonly alt: string; readonly onMissing?: (id: string) => void },
): HTMLElement {
  const url = assets[id];
  if (url === undefined) {
    onMissing?.(id);
    return h('span', { class: 'bgs-missing-asset', role: 'img', 'aria-label': alt }, alt);
  }
  return h('img', { src: url, alt, draggable: 'false' });
}
