import type { GameManifest } from '@boardgame-studio/game-sdk';
import { listAssets } from './assets.js';
import { checkFiles, readManifest, type Project } from './read-project.js';

/** A project that stays open while its files change. */
export class OpenProject implements Project {
  readonly folder: string;
  readonly #listeners = new Set<() => void>();
  #manifest: GameManifest;
  #problem: string | null = null;

  constructor({ folder, manifest }: Project) {
    this.folder = folder;
    this.#manifest = manifest;
  }

  /** The last manifest without a problem. */
  get manifest(): GameManifest {
    return this.#manifest;
  }

  /** What is wrong with the manifest or the assets now, or `null`. */
  get problem(): string | null {
    return this.#problem;
  }

  /** Reads the manifest and the list of assets again. */
  refresh(): void {
    try {
      const manifest = readManifest(this.folder);
      checkFiles(this.folder, manifest);
      listAssets({ folder: this.folder, manifest });
      this.#manifest = manifest;
      this.#problem = null;
    } catch (error) {
      this.#problem = error instanceof Error ? error.message : String(error);
    }
    for (const listener of [...this.#listeners]) listener();
  }

  /** Returns a function that removes the listener. */
  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}
