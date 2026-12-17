import type { CardFace, CardNode } from '@boardgame-studio/presentation-contract';
import { rankOf, suitOf, type PlayingCard, type Rank, type Suit } from '../rules/index.js';

const BLACK = '#1f2933';
const RED = '#c0392b';
const SUITS: Record<
  Suit,
  { readonly symbol: string; readonly name: string; readonly color: string }
> = {
  C: { symbol: '♣', name: 'clubs', color: BLACK },
  D: { symbol: '♦', name: 'diamonds', color: RED },
  H: { symbol: '♥', name: 'hearts', color: RED },
  S: { symbol: '♠', name: 'spades', color: BLACK },
};
const RANK_NAMES: Partial<Record<Rank, string>> = {
  T: '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
  A: 'Ace',
};

/** The back of every card, for `CardNode.back`. The image is an asset of this plugin. */
export const CARD_BACK = {
  asset: 'playing-cards:card-back',
  color: '#7b2d3b',
} as const satisfies CardNode['back'];

/** Returns the front of a card, for `CardNode.face`. */
export function getCardFace(card: PlayingCard): CardFace {
  const { symbol, color } = SUITS[suitOf(card)];
  const rank = rankOf(card);
  return { text: rank === 'T' ? '10' : rank, symbol, color, background: '#fdfaf5' };
}

/** Returns a name such as "Queen of spades", for the label of a card. */
export function getCardName(card: PlayingCard): string {
  const rank = rankOf(card);
  return `${RANK_NAMES[rank] ?? rank} of ${SUITS[suitOf(card)].name}`;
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
