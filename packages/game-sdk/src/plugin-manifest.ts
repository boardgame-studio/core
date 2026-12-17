import { z } from 'zod';
import { projectPath, versionRange } from './manifest.js';

const pluginManifestSchema = z.strictObject({
  $schema: z.string().optional(),
  /** The version of the manifest format. */
  manifestVersion: z.literal(1),
  /** A stable name in lowercase words with hyphens. It comes before the IDs of the assets. */
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
  /** The platform versions that the plugin supports. */
  platform: versionRange,
  /** The folder with images, sounds, and fonts. */
  assets: projectPath.optional(),
});

/** The content of `plugin.json`. It says what a plugin adds to a game. */
export type PluginManifest = z.infer<typeof pluginManifestSchema>;

export type PluginManifestResult =
  | { readonly ok: true; readonly manifest: PluginManifest }
  /** The message names every problem and the field that it is in. */
  | { readonly ok: false; readonly message: string };

/** Checks the parsed JSON of a `plugin.json` file. */
export function parsePluginManifest(json: unknown): PluginManifestResult {
  const result = pluginManifestSchema.safeParse(json);
  return result.success
    ? { ok: true, manifest: result.data }
    : { ok: false, message: z.prettifyError(result.error) };
}
