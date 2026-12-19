import type { CardFace, CardNode } from '@boardgame-studio/scene-contract';
import { CARD_BACK_ASSET, getCardMarks, type PlayingCard } from '../core/index.js';

export { getCardName } from '../core/index.js';

const BLACK = '#1f2933';
const RED = '#c0392b';

/** The back of every card, for `CardNode.back`. The image is an asset of this plugin. */
export const CARD_BACK = {
  asset: CARD_BACK_ASSET,
  color: '#7b2d3b',
} as const satisfies CardNode['back'];

/** Returns the front of a card, for `CardNode.face`. */
export function getCardFace(card: PlayingCard): CardFace {
  const { rank, symbol, isRed } = getCardMarks(card);
  return { text: rank, symbol, color: isRed ? RED : BLACK, background: '#fdfaf5' };
}

export interface FanOptions {
  readonly width: number;
  readonly height: number;
  /** The distance between two cards. */
  readonly spread?: number;
  /** The angle between two cards, in degrees. */
  readonly tilt?: number;
}

/**
 * Shows a hand that the viewer cannot see as a fan of backs around (0, 0), for a group at the seat
 * of the player. There is one back for each card. The IDs say only the place in the fan, so they
 * reveal nothing about the cards.
 */
export function fanOfBacks(
  id: string,
  count: number,
  { width, height, spread = 12, tilt = 3 }: FanOptions,
): CardNode[] {
  return Array.from({ length: count }, (_card, index): CardNode => {
    const offset = index - (count - 1) / 2;
    return {
      kind: 'card',
      id: `${id}-${index}`,
      x: offset * spread,
      // The cards at the ends sink a little, as in a hand.
      y: offset * offset * 0.5,
      rotation: offset * tilt,
      width,
      height,
      face: null,
      back: CARD_BACK,
    };
  });
}
