import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';
import { hashBytes, sortRecord } from '@boardgame-studio/studio-project';

/** Where a build says which source it came from, in the game folder. */
export const BUILD_SOURCE = '.bgs/build-source.json';

/**
 * The source of the bundle in `.bgs/bundle`, so that a host can tell whether the build is out of
 * date. File times cannot: a branch switch changes them too. It is beside the bundle and not in it,
 * because sources that differ in a comment give the same bundle, which has one manifest.
 */
export interface BuildSource {
  readonly version: 1;
  /** Of the bundle that it belongs to. */
  readonly contentHash: string;
  /** Every file of the game folder that the build used, with its hash as in a bundle. */
  readonly files: Readonly<Record<string, string>>;
  /** Folders where a new file belongs to the build too: the assets. */
  readonly folders: readonly string[];
}

/** Files that a build reads for the modules in their folder and below. */
const SETTINGS = ['package.json', 'tsconfig.json'];

/** Collects the files of a game folder that go into a build. */
export class SourceFiles {
  readonly #folder: string;
  readonly #files = new Set<string>();

  constructor(folder: string) {
    this.#folder = realpathSync(folder);
  }

  /** Adds a file, if it is the game's own: in its folder, and not in `node_modules` or `.bgs`. */
  add(file: string): void {
    if (!path.isAbsolute(file) || !existsSync(file)) return;
    const own = path.relative(this.#folder, realpathSync(file)).split(path.sep);
    if (path.isAbsolute(own.join(path.sep)) || own[0] === '..') return;
    if (own.some((part) => part === 'node_modules' || part.startsWith('.'))) return;
    this.#files.add(own.join('/'));
  }

  /** Adds every module of a build. */
  plugin(): Plugin {
    const add = (id: string) => {
      this.add(id.replace(/\?.*$/, ''));
    };
    return {
      name: 'bgs:source-files',
      buildEnd() {
        for (const id of this.getModuleIds()) add(id);
      },
    };
  }

  /** The files with their hashes, and the settings that apply to them. */
  hash(): Record<string, string> {
    const all = new Set(this.#files);
    for (const file of this.#files) {
      let folder = file;
      do {
        folder = path.posix.dirname(folder);
        for (const name of SETTINGS) {
          const settings = path.posix.join(folder, name);
          if (existsSync(path.join(this.#folder, settings))) all.add(settings);
        }
      } while (folder !== '.');
    }
    return sortRecord(
      Object.fromEntries(
        [...all].map((file) => [file, hashBytes(readFileSync(path.join(this.#folder, file)))]),
      ),
    );
  }
}

export function writeBuildSource(folder: string, source: BuildSource): void {
  writeFileSync(path.join(folder, BUILD_SOURCE), `${JSON.stringify(source, null, 2)}\n`);
}
