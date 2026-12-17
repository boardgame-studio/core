import type { GameManifest } from '@boardgame-studio/game-sdk';
import { listAssets } from './assets.js';
import { readPlugins, type InstalledPlugin } from './plugins.js';
import { checkFiles, readManifest, type Project } from './read-project.js';

/** A project that stays open while its files change. */
export class OpenProject implements Project {
  readonly folder: string;
  readonly #listeners = new Set<() => void>();
  #manifest: GameManifest;
  #plugins: readonly InstalledPlugin[];
  #problem: string | null = null;

  constructor({ folder, manifest, plugins }: Project) {
    this.folder = folder;
    this.#manifest = manifest;
    this.#plugins = plugins;
  }

  /** The last manifest without a problem. */
  get manifest(): GameManifest {
    return this.#manifest;
  }

  get plugins(): readonly InstalledPlugin[] {
    return this.#plugins;
  }

  /** What is wrong with the manifest, the plugins, or the assets now, or `null`. */
  get problem(): string | null {
    return this.#problem;
  }

  /** Reads the manifests and the list of assets again. */
  refresh(): void {
    try {
      const manifest = readManifest(this.folder);
      checkFiles(this.folder, manifest);
      const plugins = readPlugins(this.folder, manifest);
      listAssets({ folder: this.folder, manifest, plugins });
      this.#manifest = manifest;
      this.#plugins = plugins;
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
