import { mkdir, readdir, readFile, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gameVersion } from '@boardgame-studio/sdk';
import { saveNameSchema, type SaveInfo } from '@boardgame-studio/studio-protocol';
import {
  getVersionFolder,
  listVersions,
  Problem,
  type OutputKind,
} from '@boardgame-studio/studio-project';

/** Keeps named JSON files of one kind for each version of a game, such as in `.bgs/0.3.0/saves`. */
export class SaveStore {
  readonly #gameFolder: string;
  readonly #kind: OutputKind;

  constructor(gameFolder: string, kind: OutputKind) {
    this.#gameFolder = gameFolder;
    this.#kind = kind;
  }

  /** Those of all versions, the newest first. */
  async list(): Promise<SaveInfo[]> {
    const saves = await Promise.all(
      listVersions(this.#gameFolder).map((version) => this.#listOf(version)),
    );
    return saves.flat().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  async #listOf(version: string): Promise<SaveInfo[]> {
    const folder = await this.#openFolder(version);
    const files = await readdir(folder).catch(ignoreMissing);
    const saves = await Promise.all(
      (files ?? []).map(async (file) => {
        const name = file.endsWith('.json') ? file.slice(0, -'.json'.length) : '';
        if (!saveNameSchema.safeParse(name).success) return [];
        const { mtime } = await stat(path.join(folder, file));
        return [{ version, name, savedAt: mtime.toISOString() }];
      }),
    );
    return saves.flat();
  }

  /** Returns `null` when there is no such save. */
  async read(version: string, name: string): Promise<string | null> {
    const file = await this.#openFile(version, name);
    return (await readFile(file, 'utf8').catch(ignoreMissing)) ?? null;
  }

  /** Replaces an older save with the same name in the same version. */
  async write(version: string, name: string, json: string): Promise<void> {
    const file = await this.#openFile(version, name);
    await mkdir(path.dirname(file), { recursive: true });
    // A crash while writing must not destroy the older save.
    const temporary = `${file}.tmp`;
    await writeFile(temporary, json);
    await rename(temporary, file);
  }

  async delete(version: string, name: string): Promise<void> {
    await rm(await this.#openFile(version, name), { force: true });
  }

  /** The place of a file, without its ending. Throws a `Problem` for a name that is not possible. */
  placeOf(version: string, name: string): string {
    for (const parsed of [gameVersion.safeParse(version), saveNameSchema.safeParse(name)]) {
      if (!parsed.success) {
        throw new Problem(parsed.error.issues[0]?.message ?? 'This name is not possible.');
      }
    }
    return path.join(this.#folderOf(version), name);
  }

  async #openFile(version: string, name: string): Promise<string> {
    const place = this.placeOf(version, name);
    await this.#openFolder(version);
    return `${place}.json`;
  }

  #folderOf(version: string): string {
    return path.join(getVersionFolder(this.#gameFolder, version), this.#kind);
  }

  /** Returns the folder of a version. A link could lead out of the game folder, so it is refused. */
  async #openFolder(version: string): Promise<string> {
    const folder = this.#folderOf(version);
    const real = await realpath(folder).catch(ignoreMissing);
    const root = path.resolve(folder, '../../..');
    const expected = path.join(await realpath(root), path.relative(root, folder));
    if (real !== null && real !== expected) {
      throw new Problem(`${folder} must be a normal folder, and not a link.`);
    }
    return folder;
  }
}

function ignoreMissing(error: NodeJS.ErrnoException): null {
  if (error.code === 'ENOENT') return null;
  throw error;
}
