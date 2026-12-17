import { z, type GameManifest } from '@boardgame-studio/game-sdk';

/**
 * The API of the local server. The Studio gets everything about a project from here, and does not
 * know where the project is.
 *
 * | Request                  | Answer                                          |
 * | ------------------------ | ----------------------------------------------- |
 * | `GET project`            | `ProjectInfo`                                   |
 * | `GET assets`             | `AssetInfo[]`                                   |
 * | `GET saves`              | `SaveInfo[]`                                    |
 * | `GET saves/<name>`       | The saved JSON                                  |
 * | `PUT saves/<name>`       | Saves the JSON of the request                   |
 * | `DELETE saves/<name>`    | Deletes it                                      |
 * | `GET jobs`               | `Job[]`                                         |
 * | `POST jobs`              | Starts a `JobRequest`, and answers with a `Job` |
 * | `DELETE jobs/<id>`       | Cancels the job                                 |
 * | `GET events`             | A stream of `ServerEvent`                       |
 *
 * The requests above go to the server of one game. The server with the list of all games knows these:
 *
 * | Request                    | Answer                                                      |
 * | -------------------------- | ----------------------------------------------------------- |
 * | `GET library`              | `LibraryFolder[]`                                           |
 * | `POST library`             | Adds the folder of an `AddFolderRequest`                    |
 * | `DELETE library/<folder>`  | Removes a folder from the list. The files stay as they are  |
 * | `POST games/<folder>`      | Starts the server of a game, and answers with an `OpenedGame` |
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

export interface ProjectInfo {
  readonly manifest: GameManifest;
  readonly platformVersion: string;
  /** `null` when the folder is not in a git repository. The exact code is unknown then. */
  readonly code: CodeVersion | null;
  /** A problem with the files of the project since it was opened, or `null`. */
  readonly problem: string | null;
  /** The address of the list with all games. */
  readonly gamesUrl: string;
}

/** A folder that the developer has added. It is a game, or it contains games. */
export interface LibraryFolder {
  /** The absolute path. */
  readonly folder: string;
  /** Empty when the folder has no games anymore. */
  readonly games: readonly GameEntry[];
}

export interface GameEntry {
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

export interface OpenedGame {
  /** The address of the Studio with this game. */
  readonly url: string;
}

/** The page with the list of all games. The server of one game does not have it. */
export const GAMES_PAGE = '/games';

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
