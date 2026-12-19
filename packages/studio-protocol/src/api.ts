import { z, type GameManifest } from '@boardgame-studio/game-sdk';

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
 * | `GET saves`              | `SaveInfo[]`                                    |
 * | `GET saves/<name>`       | The saved JSON                                  |
 * | `PUT saves/<name>`       | Saves the JSON of the request                   |
 * | `DELETE saves/<name>`    | Deletes it                                      |
 * | `GET jobs`               | `Job[]`                                         |
 * | `POST jobs`              | Starts a `JobRequest`, and answers with a `Job` |
 * | `DELETE jobs/<id>`       | Cancels the job                                 |
 * | `GET events`             | A stream of `ServerEvent`                       |
 *
 * The requests above are for one game, below `games/<id>/`. The Studio forwards them to the server of
 * the game, and starts it when needed. The Studio itself knows these:
 *
 * | Request                    | Answer                                                      |
 * | -------------------------- | ----------------------------------------------------------- |
 * | `GET library`              | `LibraryFolder[]`                                           |
 * | `POST library`             | Adds the folder of an `AddFolderRequest`                    |
 * | `DELETE library/<folder>`  | Removes a folder from the list. The files stay as they are  |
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
  /** Why the game cannot be opened, or `null`. */
  readonly problem: string | null;
}

export const addFolderSchema = z.strictObject({ folder: z.string().trim().min(1) });
export type AddFolderRequest = z.infer<typeof addFolderSchema>;

/** The page with the list of all games. */
export const GAMES_PAGE = '/games';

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

export interface SaveInfo {
  readonly name: string;
  /** An ISO date. */
  readonly savedAt: string;
}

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
