import path from 'node:path';
import type { BuildInfo, CodeVersion } from '@boardgame-studio/studio-protocol';
import {
  getCodeVersion,
  listAssets,
  listBuilds,
  toGameManifest,
  type Bundle,
  type OpenProject,
} from '@boardgame-studio/studio-project';
import type { GameManifest } from '@boardgame-studio/sdk';

/** A file of an asset. */
interface AssetPlace {
  /** The absolute path of the file. */
  readonly file: string;
  /** The path to show, such as `client/assets/board.svg` or `@scope/plugin/assets/back.svg`. */
  readonly shown: string;
}

/**
 * What the API of a game reads: a game folder that the developer changes, or a bundle that
 * `bgs build` wrote.
 */
export interface GameSource {
  /** The folder of the game or of the bundle. Its `.bgs` keeps the matches. */
  readonly folder: string;
  readonly manifest: GameManifest;
  /** What keeps the game from loading, or `null`. A bundle is checked before it opens. */
  readonly problem: string | null;
  /** The name of the bundle, or `null` for a game folder. */
  readonly bundle: string | null;
  /** Calls the listener when the files change. Returns a function that stops it. */
  onChange(listener: () => void): () => void;
  /** Each asset by its ID. */
  listAssets(): Readonly<Record<string, AssetPlace>>;
  /** The builds of a game folder, the newest first. */
  listBuilds(): BuildInfo[];
  /** The commit of the code, or `null` when it is unknown. */
  readCodeVersion(): Promise<CodeVersion | null>;
}

/** A game folder, open in the Studio. */
export function createProjectSource(project: OpenProject): GameSource {
  return {
    get folder() {
      return project.folder;
    },
    get manifest() {
      return project.manifest;
    },
    get problem() {
      return project.problem;
    },
    bundle: null,
    onChange: (listener) => project.onChange(listener),
    listAssets: () =>
      Object.fromEntries(
        Object.entries(listAssets(project)).map(([id, { plugin, path: file }]) => [
          id,
          {
            file: path.join(plugin?.folder ?? project.folder, file),
            shown: plugin ? `${plugin.packageName}/${file}` : file,
          },
        ]),
      ),
    listBuilds: () =>
      listBuilds(project.folder).map(({ version, builtAt }) => ({ version, builtAt })),
    readCodeVersion: () => getCodeVersion(project.folder),
  };
}

/** A bundle. It does not change, and its files are checked when it opens. */
export function createBundleSource(bundle: Bundle): GameSource {
  const manifest = toGameManifest(bundle);
  return {
    folder: bundle.folder,
    manifest,
    problem: null,
    bundle: bundle.name,
    onChange: () => () => undefined,
    listAssets: () =>
      Object.fromEntries(
        Object.entries(bundle.manifest.assets).map(([id, file]) => [
          id,
          { file: path.join(bundle.folder, file), shown: file },
        ]),
      ),
    listBuilds: () => [],
    readCodeVersion: () => Promise.resolve(null),
  };
}
