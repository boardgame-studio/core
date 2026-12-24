/** Identifies a player within one match. The runtime assigns it, and games treat it as opaque. */
export type PlayerId = string;

/**
 * Stands for everyone who watches a match and has no seat in it. It is never the ID of a player, so
 * a client that compares it with the players finds nobody to call "you".
 */
export const SPECTATOR_ID = 'spectator';
