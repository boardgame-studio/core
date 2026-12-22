import { z } from 'zod';
import { GAME_ID } from './game-definition.js';
import { capability, versionRange } from './manifest.js';

/** The version of the bundle format (ADR 13). A host refuses a version that it does not know. */
export const BUNDLE_VERSION = 1;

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
  agents: bundlePath.nullable(),
  /**
   * The export names of the agents in `agents.js`, in the order of the module, so that a host can
   * offer them without running the game's code. Bundles from before this field leave it out.
   */
  agentNames: z.array(z.string().min(1)).optional(),
  clients: z.array(
    z.strictObject({
      name: z.string().trim().min(1),
      kind: z.enum(['browser', 'terminal']),
      entry: bundlePath,
    }),
  ),
  /** The file of each asset, by its ID. */
  assets: z.record(z.string(), bundlePath),
  guides: z.array(z.strictObject({ title: z.string().trim().min(1), file: bundlePath })),
  capabilities: z.array(capability),
  tags: z.array(z.string()),
  /** Every other file of the bundle, with its hash. */
  files: z.record(bundlePath, hash),
  /** The hash of `files`, written as JSON with sorted keys. It names this build of the game. */
  contentHash: hash,
});

/**
 * The manifest of a game bundle: what `bgs build` writes, and what a host reads first (ADR 13).
 * Everything else in the bundle is listed in `files` with its hash.
 */
export type BundleManifest = z.infer<typeof bundleManifestSchema>;

export type BundleManifestResult =
  | { readonly ok: true; readonly manifest: BundleManifest }
  | { readonly ok: false; readonly message: string };

/** Checks the parsed JSON of a bundle manifest. A version that this SDK does not know is refused. */
export function parseBundleManifest(json: unknown): BundleManifestResult {
  const version = (json as { bundleVersion?: unknown } | null)?.bundleVersion;
  if (typeof version === 'number' && version !== BUNDLE_VERSION) {
    return {
      ok: false,
      message: `The bundle has version ${String(version)}, and this platform reads version ${String(BUNDLE_VERSION)}. Build the game again with this platform.`,
    };
  }
  const result = bundleManifestSchema.safeParse(json);
  return result.success
    ? { ok: true, manifest: result.data }
    : { ok: false, message: z.prettifyError(result.error) };
}

/** The name of a bundle: the game, its rules version, and the start of its content hash. */
export function nameBundle({ id, rulesVersion, contentHash }: BundleManifest): string {
  const digest = contentHash.slice('sha256-'.length).replace(/[+/=]/g, '').slice(0, 12);
  return `${id}@${String(rulesVersion)}+${digest}`;
}
