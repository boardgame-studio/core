import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  BUNDLE_MANIFEST,
  contentOfBundle,
  nameBundle,
  parseBundleManifest,
  type BundleManifest,
  type GameManifest,
} from '@boardgame-studio/sdk';
import { PLATFORM_VERSION, supportsPlatform } from './platform-version.js';
import { Problem } from './problem.js';

/** The hash of some bytes, as a bundle writes it: `sha256-` and the hash in base64. */
export function hashBytes(bytes: Uint8Array | string): string {
  return `sha256-${createHash('sha256').update(bytes).digest('base64')}`;
}

/** Sorts the keys of a record, so that its JSON is the same for the same content. */
export function sortRecord<Value>(record: Readonly<Record<string, Value>>): Record<string, Value> {
  return Object.fromEntries(
    Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
}

/**
 * Every file in a folder, as paths with `/`, without the manifest of the bundle. `.bgs` holds what
 * the Studio keeps there, such as saves, as in a game folder, so it is not part of the bundle.
 */
export function listBundleFiles(folder: string): string[] {
  return globSync('**/*', {
    cwd: folder,
    withFileTypes: true,
    exclude: (entry) => entry.name === LOCAL_FOLDER && entry.parentPath === folder,
  })
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(folder, path.join(entry.parentPath, entry.name)))
    .map((file) => file.split(path.sep).join('/'))
    .filter((file) => file !== BUNDLE_MANIFEST)
    .sort();
}

const LOCAL_FOLDER = '.bgs';

/** Whether a folder is a game bundle: it has the manifest of a bundle, and no `game.json`. */
export function isBundle(folder: string): boolean {
  const file = path.join(folder, BUNDLE_MANIFEST);
  if (!existsSync(file) || existsSync(path.join(folder, 'game.json'))) return false;
  try {
    const json: unknown = JSON.parse(readFileSync(file, 'utf8'));
    return typeof json === 'object' && json !== null && 'bundleVersion' in json;
  } catch {
    return false;
  }
}

/** A game bundle on disk, checked. */
export interface Bundle {
  readonly folder: string;
  readonly manifest: BundleManifest;
  /** Such as `hearts@3+0a1b2c3d4e5f`. */
  readonly name: string;
}

/**
 * Reads a game bundle that `bgs build` wrote (docs/decisions/bundles.md): checks its manifest, the version of the
 * platform, and the hash of every file. Throws a `Problem` that says what is wrong.
 */
export function readBundle(givenFolder: string): Bundle {
  const folder = path.resolve(givenFolder);
  const file = path.join(folder, BUNDLE_MANIFEST);
  if (!existsSync(file)) {
    throw new Problem(`${folder} has no ${BUNDLE_MANIFEST}, so it is not a game bundle.`);
  }
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Problem(`${file} is not valid JSON: ${(error as Error).message}`);
  }
  const result = parseBundleManifest(json);
  if (!result.ok) throw new Problem(`${file} is not a valid bundle manifest:\n${result.message}`);
  const { manifest } = result;
  if (!supportsPlatform(manifest.platform)) {
    throw new Problem(
      `The bundle of "${manifest.name}" needs version ${manifest.platform} of the platform, but this is version ${PLATFORM_VERSION}.`,
    );
  }
  const listed = new Set(Object.keys(manifest.files));
  for (const name of listBundleFiles(folder)) {
    if (!listed.has(name)) {
      throw new Problem(`The bundle has a file that its manifest does not list: ${name}`);
    }
  }
  for (const [name, hash] of Object.entries(manifest.files)) {
    const place = path.join(folder, name);
    if (!existsSync(place)) throw new Problem(`The bundle lacks the file ${name}.`);
    if (hashBytes(readFileSync(place)) !== hash) {
      throw new Problem(`The file ${name} of the bundle has changed since it was built.`);
    }
  }
  if (hashBytes(contentOfBundle(json)) !== manifest.contentHash) {
    throw new Problem(`The content hash of the bundle does not fit its content.`);
  }
  const named = [
    manifest.rules,
    manifest.bots,
    manifest.metrics ?? null,
    manifest.tutorial ?? null,
    ...manifest.clients.map(({ entry }) => entry),
    manifest.cover,
    manifest.background,
  ];
  for (const name of [...named, ...Object.values(manifest.assets)]) {
    if (name !== null && !listed.has(name)) {
      throw new Problem(`The manifest of the bundle names ${name}, which is not in "files".`);
    }
  }
  return { folder, manifest, name: nameBundle(manifest) };
}

/**
 * The `game.json` that a bundle stands for, so that a loader can check the bundle with `checkGame`
 * as it checks a folder. The paths are paths in the bundle.
 */
export function toGameManifest({ manifest }: Bundle): GameManifest {
  return {
    manifestVersion: 3,
    id: manifest.id,
    name: manifest.name,
    description: manifest.description,
    ...(manifest.version === undefined ? {} : { version: manifest.version }),
    platform: manifest.platform,
    rules: manifest.rules,
    clients: manifest.clients.map(({ name, kind, entry }) => ({ name, kind, module: entry })),
    ...(manifest.bots === null ? {} : { bots: manifest.bots }),
    ...(manifest.metrics === undefined ? {} : { metrics: manifest.metrics }),
    ...(manifest.tutorial === undefined ? {} : { tutorial: manifest.tutorial }),
    assets: 'assets',
    ...(manifest.cover === null ? {} : { cover: manifest.cover }),
    ...(manifest.background === null ? {} : { background: manifest.background }),
    plugins: manifest.plugins.map(({ package: name }) => name),
    ...(manifest.colors === undefined ? {} : { colors: manifest.colors }),
    guides: manifest.guides,
    capabilities: manifest.capabilities,
    tags: manifest.tags,
  };
}
