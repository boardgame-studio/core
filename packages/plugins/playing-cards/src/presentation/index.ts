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
