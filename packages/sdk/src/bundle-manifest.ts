import { z } from 'zod';
import { pieceColorsSchema } from './colors.js';
import { GAME_ID } from './game-definition.js';
import { capability, versionRange, gameVersion } from './manifest.js';

/**
 * The version of the bundle format (docs/decisions/bundles.md). Version 2 calls `agents` `bots`. Version 3 adds the
 * cover and the background, and its content hash covers the whole manifest (docs/decisions/projects.md). A host also
 * reads every version before, and refuses a version that it does not know (docs/decisions/open-core.md).
 */
export const BUNDLE_VERSION = 3;

/** The name of the manifest in a bundle. */
export const BUNDLE_MANIFEST = 'manifest.json';

/** A path inside the bundle, with `/`, and without `..`. */
const bundlePath = z.string().regex(/^(?!.*(?:^|\/)\.\.?(?:\/|$))[^/\\:][^\\:]*$/, {
  error: 'Expected a path inside the bundle.',
});

/** A SHA-256 hash, written as `sha256-` and the hash in base64. */
const hash = z.string().regex(/^sha256-[A-Za-z0-9+/]{43}=$/, {
  error: 'Expected a hash such as "sha256-…".',
});

const bundleManifestSchema = z.strictObject({
  bundleVersion: z.literal(BUNDLE_VERSION),
  id: z.string().regex(GAME_ID),
  /** From `game.json`. Only there when the game has one, so that older hosts still read the others. */
  version: gameVersion.optional(),
  rulesVersion: z.int().min(1),
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
  players: z.strictObject({ min: z.int().min(1), max: z.int().min(1) }),
  /** The platform versions that the game supports, from `game.json`. */
  platform: versionRange,
  plugins: z.array(
    z.strictObject({
      id: z.string().min(1),
      package: z.string().min(1),
      version: z.string().min(1),
    }),
  ),
  rules: bundlePath,
  bots: bundlePath.nullable(),
  /** Only there when the game has metrics, so that older hosts still read the other games. */
  metrics: bundlePath.optional(),
  /** Only there when the game has a tutorial, so that older hosts still read the other games. */
  tutorial: bundlePath.optional(),
  clients: z.array(
    z.strictObject({
      name: z.string().trim().min(1),
      kind: z.enum(['browser', 'terminal']),
      entry: bundlePath,
    }),
  ),
  /** The file of each asset, by its ID. */
  assets: z.record(z.string(), bundlePath),
  /** The files of these two images, which are also assets. */
  cover: bundlePath.nullable(),
  background: bundlePath.nullable(),
  guides: z.array(z.strictObject({ title: z.string().trim().min(1), file: bundlePath })),
  /** Only there when the game has colors, so that older hosts still read the other games. */
  colors: pieceColorsSchema.optional(),
  capabilities: z.array(capability),
  tags: z.array(z.string()),
  /** Every other file of the bundle, with its hash. */
  files: z.record(bundlePath, hash),
  /** The hash of `contentOfBundle`. It names this build of the game. */
  contentHash: hash,
});

const withoutImages = bundleManifestSchema.omit({ cover: true, background: true });

/** Version 2, from before the cover and the background. */
const secondBundleManifestSchema = withoutImages
  .extend({ bundleVersion: z.literal(2) })
  .transform((second): BundleManifest => ({
    ...second,
    bundleVersion: BUNDLE_VERSION,
    cover: null,
    background: null,
  }));

/** Version 1, from before "bot" was the word for a computer player. */
const firstBundleManifestSchema = withoutImages
  .omit({ bots: true })
  .extend({
    bundleVersion: z.literal(1),
    agents: bundlePath.nullable(),
    agentNames: z.array(z.string().min(1)).optional(),
  })
  .transform(({ agents, ...first }): BundleManifest => {
    // A host asks the game for the names of its bots now.
    delete first.agentNames;
    return {
      ...first,
      bundleVersion: BUNDLE_VERSION,
      bots: agents,
      cover: null,
      background: null,
    };
  });

/**
 * The manifest of a game bundle: what `bgs build` writes, and what a host reads first (docs/decisions/bundles.md).
 * Everything else in the bundle is listed in `files` with its hash.
 */
export type BundleManifest = z.infer<typeof bundleManifestSchema>;

export type BundleManifestResult =
  | { readonly ok: true; readonly manifest: BundleManifest }
  | { readonly ok: false; readonly message: string };

/**
 * Checks the parsed JSON of a bundle manifest, and turns an older version into the current one. A
 * version that this SDK does not know is refused.
 */
export function parseBundleManifest(json: unknown): BundleManifestResult {
  const version = (json as { bundleVersion?: unknown } | null)?.bundleVersion;
  if (typeof version === 'number' && ![1, 2, BUNDLE_VERSION].includes(version)) {
    return {
      ok: false,
      message: `The bundle has version ${String(version)}, and this platform reads versions 1 to ${String(BUNDLE_VERSION)}. Build the game again with this platform.`,
    };
  }
  const schema =
    version === 1
      ? firstBundleManifestSchema
      : version === 2
        ? secondBundleManifestSchema
        : bundleManifestSchema;
  const result = schema.safeParse(json);
  return result.success
    ? { ok: true, manifest: result.data }
    : { ok: false, message: z.prettifyError(result.error) };
}

/**
 * The text whose SHA-256 is the `contentHash` of a bundle: its manifest without the hash, as JSON
 * with sorted keys. So a change of only the name or the description gives another bundle. Before
 * version 3 it is only the list of files. Takes the JSON as it is in the bundle, because
 * `parseBundleManifest` turns an older version into the current one.
 */
export function contentOfBundle(json: unknown): string {
  const content = Object.fromEntries(
    Object.entries(json as object).filter(([key]) => key !== 'contentHash'),
  ) as Readonly<Record<string, unknown>>;
  return JSON.stringify(sortKeys(Number(content.bundleVersion) < 3 ? content.files : content));
}

/** The same value with the keys of every object in order. Lists keep their order. */
function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, item]) => [key, sortKeys(item)]),
  );
}

/**
 * The name of a bundle: the game, its version, and the start of its content hash. A game without a
 * version has the one of its rules there.
 */
export function nameBundle({ id, version, rulesVersion, contentHash }: BundleManifest): string {
  const digest = contentHash.slice('sha256-'.length).replace(/[+/=]/g, '').slice(0, 12);
  return `${id}@${version ?? String(rulesVersion)}+${digest}`;
}
