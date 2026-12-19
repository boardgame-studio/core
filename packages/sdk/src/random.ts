/** The only source of randomness that game rules may use. */
export interface Random {
  /** Returns an integer between `min` and `max`, including both. */
  integer(min: number, max: number): number;

  /** Rolls several dice and returns each value. */
  rollDice(count: number, sides?: number): number[];

  /** Returns the items in a random order. The given list does not change. */
  shuffle<Item>(items: readonly Item[]): Item[];

  /** Returns one item. Every item is equally likely. */
  pick<Item>(items: readonly Item[]): Item;

  /**
   * Returns one item. A weight of 3 makes it three times as likely as a weight of 1.
   *
   * Weights are integers, and an item with the weight 0 is never picked.
   */
  pickWeighted<Item>(choices: readonly WeightedChoice<Item>[]): Item;
}

export interface WeightedChoice<Item> {
  readonly item: Item;
  readonly weight: number;
}
