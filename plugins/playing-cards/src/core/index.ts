export const SUITS = ['C', 'D', 'H', 'S'] as const;
/** From lowest to highest. `T` is the ten. */
export const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A'] as const;

export type Suit = (typeof SUITS)[number];
export type Rank = (typeof RANKS)[number];
/** A playing card, such as `QS` for the queen of spades. */
export type PlayingCard = `${Rank}${Suit}`;

/** Returns the 52 playing cards in a fixed order. Shuffle them with `context.random`. */
export function createPlayingCards(): PlayingCard[] {
  return SUITS.flatMap((suit) => RANKS.map((rank): PlayingCard => `${rank}${suit}`));
}

export function suitOf(card: PlayingCard): Suit {
  return card.charAt(1) as Suit;
}

export function rankOf(card: PlayingCard): Rank {
  return card.charAt(0) as Rank;
}

const SUIT_NAMES: Record<Suit, string> = { C: 'clubs', D: 'diamonds', H: 'hearts', S: 'spades' };
const SUIT_SYMBOLS: Record<Suit, string> = { C: '♣', D: '♦', H: '♥', S: '♠' };
const RANK_NAMES: Partial<Record<Rank, string>> = {
  T: '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
  A: 'Ace',
};

/** The asset ID of the image for the back of every card. */
export const CARD_BACK_ASSET = 'playing-cards:card-back';

/** Returns a name such as "Queen of spades", for a label or an announcement. */
export function getCardName(card: PlayingCard): string {
  const rank = rankOf(card);
  return `${RANK_NAMES[rank] ?? rank} of ${SUIT_NAMES[suitOf(card)]}`;
}

/** What the face of a card shows: the rank as on the card (`10` for the ten), and the suit symbol. */
export function getCardMarks(card: PlayingCard): {
  readonly rank: string;
  readonly symbol: string;
  readonly isRed: boolean;
} {
  const suit = suitOf(card);
  const rank = rankOf(card);
  return {
    rank: rank === 'T' ? '10' : rank,
    symbol: SUIT_SYMBOLS[suit],
    isRed: suit === 'H' || suit === 'D',
  };
}
