import path from 'node:path';

/**
 * Turns the name of a game folder into an id: lowercase letters and digits, with single hyphens.
 * The core package of a game from the template is in `core`, so its id comes from the folder above.
 */
export function toGameId(folder: string): string {
  const name = path.basename(folder);
  const id = (name === 'core' ? path.basename(path.dirname(folder)) : name)
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replaceAll(/[đĐ]/g, 'd')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, '-')
    .slice(0, 40)
    .replaceAll(/^-+|-+$/g, '');
  return id === '' ? 'game' : id;
}

/**
 * Gives each game folder an id for its addresses. A folder keeps its id as long as the Studio runs.
 * When two folders have the same name, the later one gets a number, such as `hearts-2`.
 */
export class GameIds {
  readonly #ids = new Map<string, string>();
  readonly #folders = new Map<string, string>();

  /** Gives ids to folders in this order. Earlier folders keep the ids they have. */
  assign(folders: Iterable<string>): void {
    for (const folder of folders) this.idOf(folder);
  }

  idOf(folder: string): string {
    const known = this.#ids.get(folder);
    if (known !== undefined) return known;
    const base = toGameId(folder);
    let id = base;
    for (let number = 2; this.#folders.has(id); number++) id = `${base}-${number}`;
    this.#ids.set(folder, id);
    this.#folders.set(id, folder);
    return id;
  }

  folderOf(id: string): string | null {
    return this.#folders.get(id) ?? null;
  }
}
