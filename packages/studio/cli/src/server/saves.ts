import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { saveNameSchema, type SaveInfo } from '@boardgame-studio/studio-protocol';
import { Problem } from '@boardgame-studio/studio-project';

/** Keeps named JSON files in a folder of the game, `.bgs/saves` unless it says another. */
export class SaveStore {
  readonly #folder: string;
  readonly #root: string;
  readonly #place: string;

  constructor(gameFolder: string, place = '.bgs/saves') {
    this.#root = gameFolder;
    this.#place = place;
    this.#folder = path.join(gameFolder, place);
  }

  /** The newest first. */
  async list(): Promise<SaveInfo[]> {
    await this.#checkFolder();
    const files = await readdir(this.#folder).catch(ignoreMissing);
    const saves = await Promise.all(
      (files ?? []).map(async (file) => {
        const name = file.endsWith('.json') ? file.slice(0, -'.json'.length) : '';
        if (!saveNameSchema.safeParse(name).success) return [];
        const { mtime } = await stat(path.join(this.#folder, file));
        return [{ name, savedAt: mtime.toISOString() }];
      }),
    );
    return saves.flat().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  /** Returns `null` when there is no such save. */
  async read(name: string): Promise<string | null> {
    const file = this.#getFile(name);
    await this.#checkFolder();
    return (await readFile(file, 'utf8').catch(ignoreMissing)) ?? null;
  }

  /** Replaces an older save with the same name. */
  async write(name: string, json: string): Promise<void> {
    const file = this.#getFile(name);
    await this.#checkFolder();
    await mkdir(this.#folder, { recursive: true });
    // A crash while writing must not destroy the older save.
    const temporary = `${file}.tmp`;
    await writeFile(temporary, json);
    await rename(temporary, file);
  }

  async delete(name: string): Promise<void> {
    const file = this.#getFile(name);
    await this.#checkFolder();
    await rm(file, { force: true });
  }

  #getFile(name: string): string {
    const parsed = saveNameSchema.safeParse(name);
    if (!parsed.success) {
      throw new Problem(parsed.error.issues[0]?.message ?? 'This name is not possible.');
    }
    return path.join(this.#folder, `${parsed.data}.json`);
  }

  /** A link could lead out of the game folder. */
  async #checkFolder(): Promise<void> {
    const real = await realpath(this.#folder).catch(ignoreMissing);
    const expected = path.join(await realpath(this.#root), this.#place);
    if (real !== null && real !== expected) {
      throw new Problem(`${this.#folder} must be a normal folder, and not a link.`);
    }
  }
}

function ignoreMissing(error: NodeJS.ErrnoException): null {
  if (error.code === 'ENOENT') return null;
  throw error;
}
