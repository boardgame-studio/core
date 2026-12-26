import { constants } from 'node:fs';
import { open, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { Problem } from './problem.js';

/**
 * Reads a file that must really be in a folder: no link leads out of it, also not one that a program
 * makes at the same time. Returns `null` when there is no such file. Throws a `Problem`.
 *
 * A game can put a link anywhere in its folder. Without this check, whoever reads the file for it
 * would give away another file of the developer.
 */
export async function readInside(
  folder: string,
  file: string,
  mostBytes: number,
): Promise<Buffer | null> {
  const place = path.join(folder, file);
  const way = path.relative(folder, place);
  if (way === '' || way.split(path.sep)[0] === '..' || path.isAbsolute(way)) {
    throw new Problem(`${file} is not in the folder.`);
  }
  // Without waiting, as a pipe in its place would never answer. Windows has neither of the two.
  const flags = constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW;
  const opened = await open(place, flags).catch((error: unknown) => {
    const { code } = error as NodeJS.ErrnoException;
    if (code === 'ENOENT') return null;
    if (code === 'ELOOP') throw new Problem(`${file} is a link, so it is not read.`);
    throw new Problem(`${file} cannot be read (${code ?? 'unknown'}).`);
  });
  if (opened === null) return null;
  try {
    const found = await opened.stat();
    if (!found.isFile()) throw new Problem(`${file} is not a file.`);
    const real = await realpath(place);
    const isInside = real === path.join(await realpath(folder), way);
    const same = await stat(real);
    // What is open must be what the path names, and not what it named a moment ago.
    if (!isInside || same.ino !== found.ino || same.dev !== found.dev) {
      throw new Problem(`${file} is behind a link, so it is not read.`);
    }
    if (found.size > mostBytes) throw new Problem(`${file} is too large.`);
    return await opened.readFile();
  } finally {
    await opened.close();
  }
}
