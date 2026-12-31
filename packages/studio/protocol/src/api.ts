import { z, type BotInfo, type GameManifest } from '@boardgame-studio/sdk';
import type { Seat } from './messages.js';

/**
 * The API of the local server. The Studio gets everything about a project from here, and does not
 * know where the project is.
 *
 * | Request                  | Answer                                          |
 * | ------------------------ | ----------------------------------------------- |
 * | `GET project`            | `ProjectInfo`                                   |
 * | `GET assets`             | `AssetInfo[]`                                   |
 * | `GET assets/<id>`        | The file of an image asset                      |
 * | `GET guides/<index>`     | `GuideText` of a guide in `game.json`           |
 * | `GET analytics`          | The JSON of `analytics.json`, or `null`         |
 * | `GET builds`             | `BuildInfo[]`, the newest first                 |
 * | `GET builds/<v>`         | `BuildPlayers` of the build of a version        |
 * | `GET saves`              | `MatchInfo[]` of all versions, the newest first |
 * | `GET saves/<v>/<name>`   | The saved JSON of a version of the game         |
 * | `PUT saves/<v>/<name>`   | Saves the JSON of the request                   |
 * | `DELETE saves/<v>/<name>`| Deletes it                                      |
 * | `GET playtests`          | `MatchInfo[]`, the same for the playtests       |
 * | `playtests/<v>/<name>`   | `GET`, `PUT` and `DELETE` as for `saves`        |
 * | `GET simulations`        | `SimulationInfo[]`, the newest first            |
 * | `simulations/<v>/<name>` | `GET` a `SimulationResult`, `PATCH` its name with a `RenameRequest`, or `DELETE` it |
 * | `GET simulations/<v>/<name>/matches/<index>` | A match of it, played again, as the JSON of a save |
 * | `GET jobs`               | `Job[]`                                         |
 * | `POST jobs`              | Starts a `JobRequest`, and answers with a `Job` |
 * | `DELETE jobs/<id>`       | Cancels the job                                 |
 * | `GET events`             | A stream of `ServerEvent`                       |
 *
 * The requests above are for one game, below `games/<id>/`. The Studio forwards them to the server of
 * the game, and starts it when needed. A build of the game has the same ones, with the id of
 * `getBuildId`. The Studio itself knows these:
 *
 * | Request                    | Answer                                                      |
 * | -------------------------- | ----------------------------------------------------------- |
 * | `GET library`              | `LibraryFolder[]`                                           |
 * | `POST library`             | Adds the folder of an `AddFolderRequest`                    |
 * | `DELETE library/<folder>`  | Removes a folder from the list. The files stay as they are  |
 * | `GET settings`             | `SettingsInfo`                                              |
 * | `PUT settings`             | Changes some of the `LocalSettings`, answers `SettingsInfo` |
 * | `PUT keys/<name>`          | Stores the `KeyRequest` under a `KeyName`                   |
 * | `DELETE keys/<name>`       | Removes the stored key                                      |
 * | `POST ai/messages`         | Asks the model an `AiRequest`, and answers with `AiAnswer`  |
 *
 * No answer contains a key. Only the local server uses them, so a key never reaches a
 * page.
 *
 * A failed request has an `ApiError` and a status that is not 2xx.
 */
export const API_PATH = '/api/';

export interface ApiError {
  /** A sentence for the developer. */
  readonly message: string;
}

export interface CodeVersion {
  /** The git commit of the game. */
  readonly commit: string;
  /** Says that the game differs from the commit. */
  readonly hasChanges: boolean;
}

/** A text for the players, such as the rules, in Markdown. */
export interface GuideText {
  readonly title: string;
  readonly text: string;
}

export interface ProjectInfo {
  readonly manifest: GameManifest;
  readonly platformVersion: string;
  /** `null` when the folder is not in a git repository. The exact code is unknown then. */
  readonly code: CodeVersion | null;
  /** The name of the bundle, such as `hearts@3+0a1b2c3d4e5f`, when the Studio plays one (docs/decisions/bundles.md). */
  readonly bundle: string | null;
  /** A problem with the files of the project since it was opened, or `null`. */
  readonly problem: string | null;
}

/** A folder that the developer has added. It is a game, or it contains games. */
export interface LibraryFolder {
  /** The absolute path. */
  readonly folder: string;
  /** Empty when the folder has no games anymore. */
  readonly games: readonly GameEntry[];
}

export interface GameEntry {
  /** Names the game in its addresses. See `getGamePage`. */
  readonly id: string;
  /** The absolute path of the folder with `game.json`. */
  readonly folder: string;
  /** `null` when `game.json` cannot be read. */
  readonly name: string | null;
  readonly description: string | null;
  readonly tags: readonly string[];
  /** The version in `game.json`, or `null`. */
  readonly version: string | null;
  /** How many can play, as the newest build says it. `null` before the first build. */
  readonly players: { readonly min: number; readonly max: number } | null;
  /** When the newest build was made, as an ISO date, or `null`. */
  readonly builtAt: string | null;
  /** Why the game cannot be opened, or `null`. */
  readonly problem: string | null;
}

export const addFolderSchema = z.strictObject({ folder: z.string().trim().min(1) });
export type AddFolderRequest = z.infer<typeof addFolderSchema>;

/** The page with the list of all games. */
export const GAMES_PAGE = '/games';

/** The page with the settings of the local server. */
export const SETTINGS_PAGE = '/settings';

/** Lowercase letters and digits, with single hyphens between them. */
const GAME_ID = '[a-z0-9]+(?:-[a-z0-9]+)*';

/** The page of the Studio with one game. The address stays the same while the game is in the list. */
export function getGamePage(id: string): string {
  return `${GAMES_PAGE}/${id}`;
}

/** Returns the id of the game for the address of its page, or `null` for any other address. */
export function readGamePage(pathname: string): string | null {
  return new RegExp(`^${GAMES_PAGE}/(${GAME_ID})$`).exec(pathname)?.[1] ?? null;
}

/** Names the build of a version in its addresses, as the id of a game does. */
export function getBuildId(game: string, version: string): string {
  return `${game}-build-${version.replaceAll('.', '-')}`;
}

/** Returns the game and the version of `getBuildId`, or `null` for any other id. */
export function readBuildId(
  id: string,
): { readonly game: string; readonly version: string } | null {
  const [, game, version] = /^(.+)-build-(\d+-\d+-\d+)$/.exec(id) ?? [];
  if (game === undefined || version === undefined) return null;
  return { game, version: version.replaceAll('-', '.') };
}

/** The address of the API of one game, below `API_PATH`. */
export function getGameApi(id: string): string {
  return `${API_PATH}games/${id}/`;
}

/**
 * The host name of the page that runs a game. It differs from the Studio, so the browser keeps them
 * apart. A replaced page gets a number, because the browser would give the old process to the same
 * name.
 */
export function getGameHost(id: string, page = 1): string {
  return `${page === 1 ? id : `${id}--${page}`}.localhost`;
}

/** Returns the id of the game for a host name of `getGameHost`, or `null` for any other name. */
export function readGameHost(hostname: string): string | null {
  return new RegExp(`^(${GAME_ID})(?:--\\d+)?\\.localhost$`).exec(hostname)?.[1] ?? null;
}

export interface AssetInfo {
  readonly id: string;
  /** The path in the game folder. */
  readonly path: string;
  /** In bytes. */
  readonly size: number;
}

/** A build of the game on this computer, which `bgs build` made. */
export interface BuildInfo {
  /** Such as `0.3.0`. Each version has one build, the last one. */
  readonly version: string;
  /** An ISO date. */
  readonly builtAt: string;
}

/** Who can play a build, such as in a simulation. */
export interface BuildPlayers {
  readonly players: { readonly min: number; readonly max: number };
  /** Without the bots that every game has. */
  readonly bots: readonly BotInfo[];
}

/** The version of a game that names none. */
export const NO_VERSION = '0.0.0';

export interface SaveInfo {
  /** The version of the game that was played. */
  readonly version: string;
  readonly name: string;
  /** An ISO date. */
  readonly savedAt: string;
}

/** What a list says about a match in a file. The Studio also keeps each playtest as it goes on. */
export interface MatchInfo extends SaveInfo {
  readonly moves: number;
  readonly seats: readonly Seat[];
  /** The names of the winners, or `null` while the match is not over. */
  readonly winners: readonly string[] | null;
}

/**
 * What a match looks like in numbers, after it was played again with its build:
 * `GET playtests/<version>/<name>/numbers`, and the same for `saves`.
 */
export interface MatchNumbers {
  /** A turn is a row of moves of one player. */
  readonly turns: number;
  /** Those of each seat, without the ones that were undone. */
  readonly moves: readonly number[];
  /** Those of each seat, or `null` without a result or for a game without scores. */
  readonly scores: readonly (number | null)[] | null;
  /** What the game tracks. Each one has one value, or one for each seat. */
  readonly metrics: readonly {
    readonly name: string;
    readonly values: readonly (number | boolean | string | null)[];
  }[];
  /** Why the game could not measure something. */
  readonly problems: readonly string[];
}

/** What a list says about the report of `bgs simulate`. */
export interface SimulationInfo extends SaveInfo {
  /** What the designer calls it, or `null`. `name` is its file, and stays. */
  readonly title: string | null;
  /** The names of the bots, one for each seat. */
  readonly bots: readonly string[];
  /** How many matches are over, of how many. A run that was stopped has fewer. */
  readonly matches: number;
  readonly planned: number;
  readonly failed: number;
}

export interface SimulationResult {
  /** The report, as `parseReport` of `@boardgame-studio/runtime-batch` reads it. */
  readonly report: unknown;
  /** The JSON of `analytics.json`, which chooses the charts, or `null` without that file. */
  readonly analytics: unknown;
}

/** A time as a name that a file can have, such as `2026-12-23 17-05-09`. */
export function nameOfTime(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const day = [date.getFullYear(), two(date.getMonth() + 1), two(date.getDate())].join('-');
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(two).join('-');
  return `${day} ${time}`;
}

/** What a designer calls something, in their own words. */
export const titleSchema = z
  .string()
  .trim()
  .min(1)
  .max(80, { error: 'A name has at most 80 characters.' })
  .regex(/^\P{Cc}+$/u, { error: 'A name is one line.' });

/** An empty title takes the name away. */
export const renameSchema = z.strictObject({ title: z.string() });

/** Names that work as a file name on every system. */
export const saveNameSchema = z
  .string()
  .max(80)
  .regex(/^[\p{L}\p{N}](?:[\p{L}\p{N} ()_-]*[\p{L}\p{N})])?$/u, {
    error: 'Use letters, digits, spaces, and hyphens for the name.',
  })
  .refine((name) => !/^(?:con|prn|aux|nul|com\d|lpt\d)$/i.test(name), {
    error: 'Windows does not allow this name.',
  });

export const jobRequestSchema = z.strictObject({ type: z.string(), input: z.unknown() });
export type JobRequest = z.infer<typeof jobRequestSchema>;

export type JobStatus = 'running' | 'done' | 'failed' | 'cancelled';

/** Work that takes long, such as many simulated matches. */
export interface Job {
  readonly id: string;
  readonly type: string;
  readonly status: JobStatus;
  /** Between 0 and 1. */
  readonly progress: number;
  /** What the job returned, when it is done. */
  readonly result: unknown;
  /** What went wrong, when it failed. */
  readonly error: string | null;
}

export type ServerEvent =
  /** Ask for the project and its assets again. */
  { readonly type: 'project-changed' } | { readonly type: 'job-changed'; readonly job: Job };

/** The settings of the local server that the developer can change in the Studio. */
export const localSettingsSchema = z.strictObject({
  /** The port of the local server, when `--port` does not name one. It applies at the next start. */
  port: z.int().min(1).max(65_535),
  /** How long a computer player may think about one move, in milliseconds. */
  botTimeLimit: z.int().min(100).max(600_000),
  /** The model that `ai/messages` asks. */
  aiModel: z.string().trim().min(1).max(100),
});
export type LocalSettings = z.infer<typeof localSettingsSchema>;

/** The keys that the Studio can keep: the one for uploads to the platform, and the one of a model provider. */
export const KEY_NAMES = ['platform', 'anthropic'] as const;
export type KeyName = (typeof KEY_NAMES)[number];

/**
 * Where a key comes from: an environment variable, the encrypted store of the Studio app, the file of
 * the Studio as plain text, or none of them.
 * Without a key of a model provider, the server can still use a sign-in of the provider's own tools.
 */
export type KeyStatus = 'environment' | 'app' | 'file' | 'none';

export interface SettingsInfo {
  readonly settings: LocalSettings;
  readonly keys: Readonly<Record<KeyName, KeyStatus>>;
  /** The keys in the file, for `bgs` in a terminal, that are not the ones in use here. */
  readonly otherKeys?: readonly KeyName[];
  /** The address of the platform that uploads go to, or `null` when the chosen one is not possible. */
  readonly platform: string | null;
}

export const keyRequestSchema = z.strictObject({ key: z.string().trim().min(1).max(500) });
export type KeyRequest = z.infer<typeof keyRequestSchema>;

/** One question to a model, with the conversation before it. */
export const aiRequestSchema = z.strictObject({
  system: z.string().max(100_000).optional(),
  messages: z
    .array(z.strictObject({ role: z.enum(['user', 'assistant']), content: z.string().min(1) }))
    .min(1),
  /** The longest answer, in tokens. The default is 16000. */
  maxTokens: z.int().min(1).max(64_000).optional(),
});
export type AiRequest = z.infer<typeof aiRequestSchema>;

export interface AiAnswer {
  readonly text: string;
  /** The model that answered. */
  readonly model: string;
  /** Why the answer ended, such as `end_turn`, `max_tokens` or `refusal`. */
  readonly stopReason: string | null;
}
