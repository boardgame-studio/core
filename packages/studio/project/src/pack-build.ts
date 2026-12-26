import path from 'node:path';
import { BUNDLE_MANIFEST, parseBundleManifest, type BundleManifest } from '@boardgame-studio/sdk';
import { hashBytes } from './bundle.js';
import { Problem } from './problem.js';
import { readInside } from './read-inside.js';

/** The file of a game that chooses its charts. It is no part of a build. */
const ANALYTICS = 'analytics.json';
/** The platform takes less than this. It only keeps a wrong file from filling the memory. */
const MOST_BYTES = 200_000_000;

/** What the platform gets of a build. */
export interface PackedBuild {
  readonly manifest: BundleManifest;
  /** The files of the bundle with its manifest, each in base64 by its path. */
  readonly files: Readonly<Record<string, string>>;
  /** The text of `analytics.json`, or `null` without one. */
  readonly analytics: string | null;
}

/**
 * Reads a build to send it, and never the source of the game. Every file must be the one that the
 * manifest names, by its hash, and really be in `root`. So a game cannot send another file of the
 * developer in the place of one of its own. It runs no code of the game. Throws a `Problem`.
 */
export async function packBuild(
  game: string,
  /** The folder of the build. */
  build: string,
  /** The folder that the build must really be in. */
  root = build,
): Promise<PackedBuild> {
  let left = MOST_BYTES;
  const read = async (file: string) => {
    const bytes = await readInside(root, path.join(path.relative(root, build), file), left);
    if (bytes === null) throw new Problem(`The build lacks the file ${file}. Build it again.`);
    left -= bytes.length;
    return bytes;
  };
  const given = await read(BUNDLE_MANIFEST);
  const parsed = parseBundleManifest(readJson(given, BUNDLE_MANIFEST));
  if (!parsed.ok) throw new Problem(`The manifest of the build is not valid:\n${parsed.message}`);
  const { manifest } = parsed;
  const files: Record<string, string> = {};
  for (const [file, hash] of Object.entries(manifest.files)) {
    const bytes = await read(file);
    if (hashBytes(bytes) !== hash) {
      throw new Problem(`The file ${file} has changed since the build. Build it again.`);
    }
    files[file] = bytes.toString('base64');
  }
  files[BUNDLE_MANIFEST] = given.toString('base64');
  const analytics = await readInside(game, ANALYTICS, left);
  if (analytics !== null) readJson(analytics, ANALYTICS);
  return { manifest, files, analytics: analytics?.toString() ?? null };
}

/** Its message says nothing about the content, which could be of another file. */
function readJson(bytes: Buffer, file: string): unknown {
  try {
    return JSON.parse(bytes.toString());
  } catch {
    throw new Problem(`${file} is not valid JSON.`);
  }
}
