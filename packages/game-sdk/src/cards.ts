import { invalidArgument } from './errors.js';
import type { PlayerId } from './player.js';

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

/** The cards of each player. */
export type Hands<Card> = Readonly<Record<PlayerId, readonly Card[]>>;

/** Takes cards from the top, which is the start of the list. */
export function drawCards<Card>(
  deck: readonly Card[],
  count: number,
): { readonly drawn: readonly Card[]; readonly deck: readonly Card[] } {
  if (!Number.isSafeInteger(count) || count < 0 || count > deck.length) {
    throw invalidArgument(`Cannot draw ${count} cards from a deck of ${deck.length}.`);
  }
  return { drawn: deck.slice(0, count), deck: deck.slice(count) };
}

/** Deals the same number of cards to each player, one card at a time. */
export function dealCards<Card>(
  deck: readonly Card[],
  players: readonly PlayerId[],
  count: number,
): { readonly hands: Hands<Card>; readonly deck: readonly Card[] } {
  const dealt = drawCards(deck, count * players.length);
  const hands = Object.fromEntries(
    players.map((playerId, seat) => [
      playerId,
      dealt.drawn.filter((_card, index) => index % players.length === seat),
    ]),
  );
  return { hands, deck: dealt.deck };
}

/**
 * Removes one copy of each given card. Returns `null` when a card is missing, so that the game can
 * refuse the command.
 *
 * It compares cards with `===`. Use text or numbers for cards, because objects from a command are
 * never identical to objects in the state.
 */
export function removeCards<Card extends string | number>(
  hand: readonly Card[],
  cards: readonly Card[],
): readonly Card[] | null {
  const remaining = [...hand];
  for (const card of cards) {
    const index = remaining.indexOf(card);
    if (index === -1) return null;
    remaining.splice(index, 1);
  }
  return remaining;
}

/** What one player sees of a hand. `cards` is `null` when the hand belongs to someone else. */
export interface HandView<Card> {
  readonly count: number;
  readonly cards: readonly Card[] | null;
}

/** Shows the viewer their own cards, and only the number of cards in every other hand. */
export function viewHands<Card>(
  hands: Hands<Card>,
  viewer: PlayerId,
): Readonly<Record<PlayerId, HandView<Card>>> {
  return Object.fromEntries(
    Object.entries(hands).map(([playerId, cards]) => [
      playerId,
      { count: cards.length, cards: playerId === viewer ? cards : null },
    ]),
  );
}
