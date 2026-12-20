import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { z } from '@boardgame-studio/sdk';
import { Problem } from '../problem.js';
import { findGames } from './find-games.js';
import { getRealPath } from './real-path.js';

const fileSchema = z.object({ folders: z.array(z.string()) });

/**
 * The folders with the games of this developer. They can be anywhere on the computer.
 *
 * The file is read each time, because several Studios can run at once.
 */
export class Library {
  readonly #file: string;

  constructor(home = process.env.BGS_HOME ?? path.join(homedir(), '.boardgame-studio')) {
    this.#file = path.join(home, 'library.json');
  }

  /** The newest folder is the first. */
  get folders(): readonly string[] {
    if (!existsSync(this.#file)) return [];
    try {
      return fileSchema.parse(JSON.parse(readFileSync(this.#file, 'utf8'))).folders;
    } catch {
      throw new Problem(
        `The list of games in ${this.#file} is damaged. Correct the file, or delete it to start with an empty list.`,
      );
    }
  }

  /** Adds a game, or a folder with several games. Throws a `Problem` when there are none. */
  add(givenFolder: string): void {
    // Checked before the folder is resolved, which would complete a path that exists here.
    const expanded = expandHome(givenFolder);
    if (!path.isAbsolute(expanded)) {
      throw new Problem(`"${givenFolder}" is not a complete path. Start with / or ~.`);
    }
    const folder = getRealPath(expanded);
    if (!existsSync(folder)) throw new Problem(`The folder ${folder} does not exist.`);
    const games = findGames(folder);
    if (games.length === 0) {
      throw new Problem(`There is no game.json in ${folder}, and none up to three folders below.`);
    }
    const { folders } = this;
    if (folders.includes(folder)) return;
    // A game that a folder in the list already contains is not added again.
    const listed = new Set(folders.flatMap((other) => findGames(other)));
    if (games.every((game) => listed.has(game))) return;
    // A folder whose games are all in the new folder is no longer needed.
    const isCovered = (other: string) => {
      const others = findGames(other);
      return others.length > 0 && others.every((game) => games.includes(game));
    };
    this.#write([folder, ...folders.filter((other) => !isCovered(other))]);
  }

  /** Forgets a folder. Its files stay as they are. */
  remove(folder: string): void {
    this.#write(this.folders.filter((other) => other !== folder));
  }

  #write(folders: readonly string[]): void {
    mkdirSync(path.dirname(this.#file), { recursive: true });
    // Another Studio never sees a half written file.
    const draft = `${this.#file}.${process.pid}`;
    writeFileSync(draft, `${JSON.stringify({ folders }, null, 2)}\n`);
    renameSync(draft, this.#file);
  }
}

function expandHome(folder: string): string {
  return folder === '~' || /^~[/\\]/.test(folder) ? path.join(homedir(), folder.slice(1)) : folder;
}
