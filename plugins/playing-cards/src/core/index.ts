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
