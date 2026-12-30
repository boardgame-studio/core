import { findNonJson, PlatformError, z, type PlayerId } from '@boardgame-studio/sdk';
import { copy } from './data.js';
import { getValidRevisions, type HistoryEntry } from './history.js';
import type { Position } from './position.js';

/** The version of this package. A test compares it with package.json. */
export const ENGINE_VERSION = '0.1.0-next.51';

const FORMAT = 'boardgame-studio/match';
const FORMAT_VERSION = 1;

const revision = z.int().min(0);
const word = z.int().min(0).max(0xffffffff);

const savedMatchSchema = z.object({
  format: z.literal(FORMAT),
  formatVersion: z.literal(FORMAT_VERSION),
  engineVersion: z.string(),
  game: z.object({ id: z.string(), version: z.int(), commit: z.string().optional() }),
  players: z.array(z.string()),
  seed: z.string(),
  options: z.unknown(),
  allowUndo: z.boolean(),
  revision,
  state: z.unknown(),
  random: z
    .tuple([word, word, word, word])
    .refine((words) => words.some((value) => value !== 0), { error: 'Expected a number above 0.' }),
  history: z.array(
    z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('command'),
        revision,
        playerId: z.string(),
        commandId: z.string().optional(),
        command: z.unknown(),
        events: z.array(z.unknown()),
      }),
      z.object({
        kind: z.literal('timeout'),
        revision,
        limitId: z.string(),
        events: z.array(z.unknown()),
      }),
      z.object({
        kind: z.literal('undo'),
        revision,
        to: revision,
        playerId: z.string().optional(),
        commandId: z.string().optional(),
      }),
    ]),
  ),
});

/** The parts of a match that stay the same from start to end. */
export interface MatchInfo {
  readonly players: readonly PlayerId[];
  readonly seed: string;
  readonly options: unknown;
  readonly allowUndo: boolean;
  /** The git commit of the game's code, when it is known. */
  readonly gameCommit?: string;
}

/**
 * A match as plain JSON data. It can be continued with `restoreSession`.
 *
 * It contains all secrets, so a player must not receive it while the match continues.
 */
export interface SavedMatch {
  readonly format: typeof FORMAT;
  readonly formatVersion: typeof FORMAT_VERSION;
  readonly engineVersion: string;
  readonly game: { readonly id: string; readonly version: number; readonly commit?: string };
  readonly players: readonly PlayerId[];
  readonly seed: string;
  readonly options: unknown;
  readonly allowUndo: boolean;
  readonly revision: number;
  readonly state: unknown;
  readonly random: Position<unknown>['random'];
  readonly history: readonly HistoryEntry<unknown, unknown>[];
}

export function createSavedMatch(
  game: { readonly id: string; readonly version: number },
  { gameCommit, ...info }: MatchInfo,
  { state, random }: Position<unknown>,
  history: readonly HistoryEntry<unknown, unknown>[],
): SavedMatch {
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    engineVersion: ENGINE_VERSION,
    game: {
      id: game.id,
      version: game.version,
      ...(gameCommit === undefined ? {} : { commit: gameCommit }),
    },
    ...info,
    revision: history.length,
    state,
    random,
    history,
  };
}

/** Checks data from a file or a database. Throws a `PlatformError` that explains the problem. */
export function parseSavedMatch(
  game: { readonly id: string; readonly version: number },
  data: unknown,
): SavedMatch {
  const header = z.object({ format: z.literal(FORMAT), formatVersion: z.int() }).safeParse(data);
  if (!header.success) throw invalid('This is not a saved match.');
  if (header.data.formatVersion !== FORMAT_VERSION) {
    throw new PlatformError(
      'INCOMPATIBLE_FORMAT',
      `This match uses version ${header.data.formatVersion} of the file format, but this engine reads version ${FORMAT_VERSION}.`,
    );
  }
  const problem = findNonJson(data);
  if (problem !== null) throw invalid(`The value at "${problem}" is not plain JSON data.`);

  const parsed = savedMatchSchema.safeParse(copy(data));
  if (!parsed.success) throw invalid(z.prettifyError(parsed.error));
  const match = parsed.data;
  const inOrder = match.history.every((entry, index) => entry.revision === index + 1);
  if (!inOrder || match.history.length !== match.revision) {
    throw invalid('The history does not lead to the saved revision.');
  }
  match.history.forEach((entry, index) => {
    const earlier = match.history.slice(0, index) as HistoryEntry<unknown, unknown>[];
    if (entry.kind === 'undo' && !getValidRevisions(earlier).slice(0, -1).includes(entry.to)) {
      throw invalid(`Revision ${entry.revision} cannot undo to revision ${entry.to}.`);
    }
  });
  if (match.game.id !== game.id) {
    throw new PlatformError(
      'WRONG_GAME',
      `This is a match of "${match.game.id}", not of "${game.id}".`,
    );
  }
  return match as SavedMatch;
}

function invalid(problem: string): PlatformError {
  return new PlatformError('INVALID_SAVED_MATCH', `The saved match is not valid. ${problem}`);
}
