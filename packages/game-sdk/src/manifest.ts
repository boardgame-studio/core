import { z } from 'zod';

export const projectPath = z.string().regex(/^(?!.*(?:^|\/)\.\.?(?:\/|$))[^/\\:][^\\:]*$/, {
  error: 'Expected a path inside the project, such as "src/rules/index.ts".',
});

const version = String.raw`(?:\^|~|[<>]=?|=)?\d+(?:\.(?:\d+|x)){0,2}(?:-[0-9A-Za-z.-]+)?`;
export const versionRange = z
  .string()
  .regex(new RegExp(String.raw`^${version}(?: (?:\|\| )?${version})*$`), {
    error: 'Expected a version range, such as "^1.2.0".',
  });

/** Features of a game that the Studio and other tools can show or use to filter games. */
const capability = z.enum(['hidden-information', 'randomness', 'simultaneous-turns']);

/** The name of an npm package, such as `@boardgame-studio/playing-cards`. */
const packageName = z.string().regex(/^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/, {
  error: 'Expected the name of an npm package, such as "@boardgame-studio/playing-cards".',
});

const manifestSchema = z.strictObject({
  $schema: z.string().optional(),
  /** The version of the manifest format. */
  manifestVersion: z.literal(1),
  name: z.string().trim().min(1),
  description: z.string().trim().min(1),
  /** The platform versions that the game supports. */
  platform: versionRange,
  /** The module whose default export is the game definition. */
  rules: projectPath,
  /** The module whose default export is the presentation adapter. */
  presentation: projectPath.optional(),
  /** The module that exports the computer players. */
  agents: projectPath.optional(),
  /** The folder with images, sounds, and fonts. */
  assets: projectPath.optional(),
  /** The plugins of the game. Each one is also a dependency in `package.json`. */
  plugins: z
    .array(packageName)
    .refine((names) => new Set(names).size === names.length, {
      error: 'Each plugin can be there only once.',
    })
    .default([]),
  /**
   * Texts for the players, such as the rules and a player aid, in Markdown. The Studio opens them
   * in a drawer next to the table.
   */
  guides: z
    .array(
      z.strictObject({
        title: z.string().trim().min(1),
        file: projectPath.regex(/\.md$/, {
          error: 'Expected a Markdown file, such as "docs/rules.md".',
        }),
      }),
    )
    .default([]),
  capabilities: z.array(capability).default([]),
  tags: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).default([]),
});

/**
 * The content of `game.json`.
 *
 * The game ID, the rules version, and the player range are in the game definition.
 */
export type GameManifest = z.infer<typeof manifestSchema>;

export type ManifestResult =
  | { readonly ok: true; readonly manifest: GameManifest }
  /** The message names every problem and the field that it is in. */
  | { readonly ok: false; readonly message: string };

/** Checks the parsed JSON of a `game.json` file. */
export function parseManifest(json: unknown): ManifestResult {
  const result = manifestSchema.safeParse(json);
  return result.success
    ? { ok: true, manifest: result.data }
    : { ok: false, message: z.prettifyError(result.error) };
}
