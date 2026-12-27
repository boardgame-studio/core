import { z } from 'zod';
import { projectPath, versionRange } from './manifest.js';

/**
 * The levels that the platform knows. `core` holds the mechanics and the bots, and the others hold
 * the parts for one technology of pictures, or for sound. A plugin can also name a level of its own.
 */
export const PLUGIN_LEVELS = ['core', 'dom', 'pixi', 'playcanvas', 'audio'] as const;

const levelName = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);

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
  /**
   * The levels of the plugin. Each one is a subpath export of the package with the same name, such
   * as `./core`. The core of a game may import only `core`, and a renderer also its own technology.
   */
  levels: z
    .array(levelName)
    .min(1)
    .refine((levels) => new Set(levels).size === levels.length, 'Each level appears only once.'),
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
