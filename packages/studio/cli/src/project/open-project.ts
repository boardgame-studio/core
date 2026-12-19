import type { GameManifest } from '@boardgame-studio/sdk';
import { listAssets } from './assets.js';
import type { InstalledPlugin } from './plugins.js';
import type { InstalledRenderer } from './renderers.js';
import { checkFiles, readManifest, readParts, type Project } from './read-project.js';

/** How long the files must stay the same before they are read again, in milliseconds. */
export const REFRESH_DELAY = 100;

/** A project that stays open while its files change. */
export class OpenProject implements Project {
  readonly folder: string;
  readonly #listeners = new Set<() => void>();
  #manifest: GameManifest;
  #coreFolder: string;
  #plugins: readonly InstalledPlugin[];
  #renderers: readonly InstalledRenderer[];
  #problem: string | null = null;
  #timer: NodeJS.Timeout | null = null;

  constructor({ folder, coreFolder, manifest, plugins, renderers }: Project) {
    this.folder = folder;
    this.#coreFolder = coreFolder;
    this.#manifest = manifest;
    this.#plugins = plugins;
    this.#renderers = renderers;
  }

  /** The last manifest without a problem. */
  get manifest(): GameManifest {
    return this.#manifest;
  }

  get coreFolder(): string {
    return this.#coreFolder;
  }

  get plugins(): readonly InstalledPlugin[] {
    return this.#plugins;
  }

  get renderers(): readonly InstalledRenderer[] {
    return this.#renderers;
  }

  /** What is wrong with the manifest, the plugins, the renderers, or the assets now, or `null`. */
  get problem(): string | null {
    return this.#problem;
  }

  /** Reads the manifests and the list of assets again. */
  refresh(): void {
    try {
      const manifest = readManifest(this.folder);
      checkFiles(this.folder, manifest);
      const { coreFolder, plugins, renderers } = readParts(this.folder, manifest);
      listAssets({ folder: this.folder, manifest, plugins });
      this.#manifest = manifest;
      this.#coreFolder = coreFolder;
      this.#plugins = plugins;
      this.#renderers = renderers;
      this.#problem = null;
    } catch (error) {
      this.#problem = error instanceof Error ? error.message : String(error);
    }
    for (const listener of [...this.#listeners]) listener();
  }

  /**
   * Reads the files again when they have not changed for a moment. An editor can empty a file
   * before it writes it, and the watcher can report only the first of these changes.
   */
  refreshSoon(): void {
    if (this.#timer) clearTimeout(this.#timer);
    this.#timer = setTimeout(() => {
      this.#timer = null;
      this.refresh();
    }, REFRESH_DELAY);
    // A change just before the end must not keep the program running.
    this.#timer.unref();
  }

  /** Returns a function that removes the listener. */
  onChange(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }
}
