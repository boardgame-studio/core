import { createImage, h, type Attributes } from '@boardgame-studio/renderer-kit-dom';
import { CARD_BACK_ASSET, getCardMarks, getCardName, type PlayingCard } from '../core/index.js';

export { getCardName } from '../core/index.js';

export interface CardOptions {
  /** `button` for a card that the player can use. A `div` is an image with the name of the card. */
  readonly tag?: 'button' | 'div';
  readonly attributes?: Attributes;
}

/**
 * The face of a card: the rank and the suit in a corner and in the middle. It has the class
 * `pc-card`, and `is-red` for hearts and diamonds. `data-card` holds the card, such as `QS`, and its
 * name is the accessible name. The look comes from `CARD_STYLES`.
 */
export function createCard(
  card: PlayingCard,
  { tag = 'div', attributes = {} }: CardOptions = {},
): HTMLElement {
  const { rank, symbol, isRed } = getCardMarks(card);
  return h(
    tag,
    {
      class: `pc-card${isRed ? ' is-red' : ''}`,
      'aria-label': getCardName(card),
      'data-card': card,
      ...(tag === 'button' ? { type: 'button' } : { role: 'img' }),
      ...attributes,
    },
    h('span', { class: 'pc-corner', 'aria-hidden': 'true' }, rank, h('br'), symbol),
    h('span', { class: 'pc-pip', 'aria-hidden': 'true' }, symbol),
  );
}

/**
 * The back of a card, with the image of this plugin. Without the image it shows a plain back, and
 * `onMissing` learns about it once for each call.
 */
export function createCardBack(
  assets: Readonly<Record<string, string>>,
  {
    alt = '',
    onMissing,
  }: { readonly alt?: string; readonly onMissing?: (id: string) => void } = {},
): HTMLElement {
  const back = h('span', { class: 'pc-back' });
  if (CARD_BACK_ASSET in assets) {
    back.append(createImage(assets, CARD_BACK_ASSET, { alt }));
  } else {
    onMissing?.(CARD_BACK_ASSET);
    if (alt) {
      back.setAttribute('role', 'img');
      back.setAttribute('aria-label', alt);
    }
  }
  return back;
}

/**
 * The look of the faces and the backs. The width follows `--card-width`, and the height is 7/5 of
 * it. Add it next to the styles of the kit.
 */
export const CARD_STYLES = `
.pc-card, .pc-back {
  --card-width: 64px;
  box-sizing: border-box;
  position: relative;
  flex: none;
  display: block;
  width: var(--card-width);
  aspect-ratio: 5 / 7;
  border-radius: calc(var(--card-width) * 0.1);
  box-shadow: 0 2px 4px rgb(0 0 0 / 35%);
}
.pc-card {
  padding: 0;
  border: 1px solid #c9c2b5;
  background: #fdfaf5;
  color: #1f2933;
  font: 700 calc(var(--card-width) * 0.24) / 1 system-ui, sans-serif;
}
.pc-card.is-red { color: #c0392b; }
.pc-corner { position: absolute; top: 6%; left: 8%; text-align: center; }
.pc-pip { position: absolute; inset: 0; display: grid; place-items: center; font-size: 1.9em; }
.pc-back { overflow: hidden; background: #7b2d3b; }
.pc-back img { display: block; width: 100%; height: 100%; object-fit: cover; }
`;
