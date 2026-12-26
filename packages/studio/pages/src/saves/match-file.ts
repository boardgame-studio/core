import { getTutorialId } from '@boardgame-studio/sdk';
import type { SavedMatch } from '@boardgame-studio/core-engine';
import {
  matchSettingsSchema,
  type GameInfo,
  type MatchReport,
  type MatchSettings,
} from '@boardgame-studio/studio-protocol';

/**
 * A saved match as the engine knows it, and in addition who sits where. Other programs can read it
 * as a normal saved match.
 */
export interface MatchFile extends SavedMatch {
  readonly seats: MatchSettings['seats'];
  /** Those who have won, or `null` while the match is not over. */
  readonly winners: readonly string[] | null;
}

export function createMatchFile(
  { seats }: MatchSettings,
  { saved, result }: MatchReport,
): MatchFile {
  return { ...saved, seats, winners: result?.winners ?? null };
}

/**
 * Finds the settings for a file, also when it comes from somewhere else and knows no seats. The
 * game page checks the match itself.
 */
export function readMatchFile(
  game: GameInfo,
  file: unknown,
): { readonly settings: MatchSettings; readonly saved: SavedMatch } {
  const content = (typeof file === 'object' && file !== null ? file : {}) as Partial<MatchFile>;
  const { seats, players, options, seed } = content;
  const known = matchSettingsSchema.shape.seats.safeParse(seats);
  const given = known.success ? known.data : [];
  const count = Array.isArray(players) ? players.length : 0;
  return {
    settings: {
      seats: Array.from({ length: Math.max(count, 1) }, (_item, index) => {
        const { name = `Player ${index + 1}`, bot = null } = given[index] ?? {};
        // The computer player may be gone since then.
        return { name, bot: bot !== null && game.bots.some(({ id }) => id === bot) ? bot : null };
      }),
      options,
      seed: typeof seed === 'string' && seed !== '' ? seed : 'unknown',
      ...(content.game?.id === getTutorialId(game.id) ? { tutorial: true as const } : {}),
    },
    saved: content as SavedMatch,
  };
}
