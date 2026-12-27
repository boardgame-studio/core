/** An effect for `createSound` of `plugin-sound`. */
export interface TabletopEffect {
  /** The IDs of the assets. They take turns. */
  readonly files: readonly string[];
  /** Balances the recordings, as some are much louder than others. */
  readonly volume: number;
  readonly isImportant?: boolean;
}

const numbered = (name: string, count: number, volume = 1): TabletopEffect => ({
  files: Array.from({ length: count }, (_, index) => `tabletop-sounds:${name}-${index + 1}`),
  volume,
});

const single = (
  name: string,
  volume: number,
  more: Pick<TabletopEffect, 'isImportant'> = {},
): TabletopEffect => ({ files: [`tabletop-sounds:${name}`], volume, ...more });

export const cards = {
  /** One card lands on the table. */
  place: numbered('card-place', 4),
  /** One card moves over the table. */
  slide: numbered('card-slide', 8, 0.9),
  /** Some cards are pushed over the table. */
  shove: numbered('card-shove', 4),
  fan: numbered('card-fan', 2, 0.8),
  /** It takes three seconds. */
  shuffle: single('card-shuffle', 1),
};

export const dice = {
  throwOne: numbered('die-throw', 4),
  throwMany: numbered('dice-throw', 3),
  shake: numbered('dice-shake', 3),
  grab: numbered('dice-grab', 2),
};

export const chips = {
  lay: numbered('chip-lay', 3),
  stack: numbered('chips-stack', 6),
  collide: numbered('chips-collide', 4),
  handle: numbered('chips-handle', 6),
};

export const pieces = {
  /** A piece lands on the board. */
  place: numbered('piece-place', 2, 0.8),
};

/** For `moments` of `createSound`. */
export const moments = {
  turn: single('turn', 0.7),
  won: single('won', 0.6, { isImportant: true }),
  lost: single('lost', 0.6, { isImportant: true }),
};
