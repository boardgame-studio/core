import { z } from 'zod';
import { PlatformError } from './errors.js';
import type { PlayerId } from './player.js';

/** A color that the pieces of a player can have, from `colors` in `game.json`. */
export const pieceColorSchema = z.strictObject({
  /** Lowercase words with hyphens, such as `dark-blue`. */
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    error: 'Expected lowercase words with hyphens, such as "dark-blue".',
  }),
  /** What a person reads. */
  name: z.string().trim().min(1).max(40),
  value: z.string().regex(/^#[0-9a-f]{6}$/i, { error: 'Expected a color such as "#1e88e5".' }),
});
export type PieceColor = z.infer<typeof pieceColorSchema>;

export const pieceColorsSchema = z
  .array(pieceColorSchema)
  .min(1)
  .max(50)
  .refine((colors) => new Set(colors.map(({ id }) => id)).size === colors.length, {
    error: 'Each color needs its own ID.',
  });

/**
 * Gives each player a color: the one that they chose, and otherwise the first that nobody has.
 * `chosen` holds the ID of the color by player. Every host uses it, so that a match looks the same
 * everywhere. It is empty for a game without colors.
 *
 * Throws a `PlatformError` with the code `INVALID_COLOR` for a color that the game does not have or
 * that two players chose, and when there are too few.
 */
export function assignColors(
  colors: readonly PieceColor[],
  players: readonly PlayerId[],
  chosen: Readonly<Record<PlayerId, string | null | undefined>> = {},
): Record<PlayerId, PieceColor> {
  if (colors.length === 0) return {};
  const free = new Map(colors.map((color) => [color.id, color]));
  const given = new Map<PlayerId, PieceColor>();
  const give = (player: PlayerId, id: string | undefined) => {
    const color = id === undefined ? undefined : free.get(id);
    if (!color) {
      const isTaken = colors.some((other) => other.id === id);
      throw new PlatformError(
        'INVALID_COLOR',
        id === undefined
          ? `The game has ${String(colors.length)} colors for ${String(players.length)} players.`
          : isTaken
            ? `Two players chose the color "${id}".`
            : `The game has no color "${id}".`,
      );
    }
    free.delete(color.id);
    given.set(player, color);
  };
  for (const player of players) {
    const id = chosen[player];
    if (id != null) give(player, id);
  }
  for (const player of players) {
    if (!given.has(player)) give(player, free.keys().next().value);
  }
  return Object.fromEntries(
    players.flatMap((id) => {
      const color = given.get(id);
      return color ? [[id, color]] : [];
    }),
  );
}
