import type { Random } from '@boardgame-studio/game-sdk';

/**
 * Exchanges hidden cards with each other, for `changeSecrets`. It returns a function for each place
 * that contains some of them, such as the deck and the hands of the others. Other cards stay.
 */
export function shuffleHidden<Card extends string | number>(
  hidden: readonly Card[],
  random: Random,
): (cards: readonly Card[]) => Card[] {
  const shuffled = random.shuffle(hidden);
  const replacement = new Map(hidden.map((card, index) => [card, shuffled[index] ?? card]));
  return (cards) => cards.map((card) => replacement.get(card) ?? card);
}
