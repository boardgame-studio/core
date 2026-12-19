/**
 * What a player can do with a node. The renderer offers each action for the mouse, for touch, and
 * for the keyboard.
 *
 * Offer only what is legal now. It does not matter for safety, because the rules check every
 * command, but players should not try moves that cannot work.
 */
export interface InteractionBinding {
  /** The node reacts like a button, for example a cell of the board. */
  readonly activate?: boolean;
  /** The node can be marked. It stays marked only when the next model says so. */
  readonly select?: { readonly selected: boolean };
  /** The node can be moved to one of the target nodes. */
  readonly drag?: { readonly targets: readonly string[] };
  /** Shows that the actions exist, but that the player cannot use them now. */
  readonly disabled?: boolean;
}
