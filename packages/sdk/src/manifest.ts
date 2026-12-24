import { z } from 'zod';
import { pieceColorsSchema } from './colors.js';
import { GAME_ID } from './game-definition.js';

export const projectPath = z.string().regex(/^(?!.*(?:^|\/)\.\.?(?:\/|$))[^/\\:][^\\:]*$/, {
  error: 'Expected a path inside the project, such as "src/rules/index.ts".',
});

/** Three numbers, such as `1.2.0`. */
export const gameVersion = z.string().regex(/^(?:0|[1-9]\d{0,5})(?:\.(?:0|[1-9]\d{0,5})){2}$/, {
  error: 'Expected three numbers, such as "1.2.0".',
});

const version = String.raw`(?:\^|~|[<>]=?|=)?\d+(?:\.(?:\d+|x)){0,2}(?:-[0-9A-Za-z.-]+)?`;
export const versionRange = z
  .string()
  .regex(new RegExp(String.raw`^${version}(?: (?:\|\| )?${version})*$`), {
    error: 'Expected a version range, such as "^1.2.0".',
  });

/** Features of a game that the Studio and other tools can show or use to filter games. */
export const capability = z.enum(['hidden-information', 'randomness', 'simultaneous-turns']);

/** The name of an npm package, such as `@boardgame-studio/plugin-playing-cards`. */
const packageName = z.string().regex(/^(?:@[a-z0-9~-][a-z0-9._~-]*\/)?[a-z0-9~-][a-z0-9._~-]*$/, {
  error: 'Expected the name of an npm package, such as "@boardgame-studio/plugin-playing-cards".',
});

/** Where a renderer runs. The Studio runs `browser` renderers. */
const rendererKind = z.enum(['browser', 'terminal']);

/**
 * A client of the game: a renderer of the protocol (docs/decisions/clients.md). Its code is either a module of the game folder, or the default
 * export of an npm package, which can live in another folder or repository.
 */
const rendererEntry = z
  .strictObject({
    /** What the Studio shows when the developer chooses a renderer. */
    name: z.string().trim().min(1),
    kind: rendererKind,
    /** A module of the game folder. Its default export is a renderer from `defineRenderer`. */
    module: projectPath.optional(),
    /** An npm package. It is also a dependency, as a plugin is. */
    package: packageName.optional(),
  })
  .refine(({ module, package: name }) => (module === undefined) !== (name === undefined), {
    error: 'A client needs either "module" or "package", and not both.',
  });

const manifestSchema = z
  .strictObject({
    $schema: z.string().optional(),
    /**
     * The version of the manifest format. Version 2 adds `id`, and version 3 calls `agents` `bots`.
     * In version 4 a part that is left out is in its standard place (`completeManifest`, docs/decisions/projects.md).
     * The versions before still open, and the Studio says how to move from 1 and 2.
     */
    manifestVersion: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
    /** The ID of the game. It must equal the `id` in the game definition. Required from version 2. */
    id: z
      .string()
      .regex(GAME_ID, { error: 'Expected lowercase words with hyphens, such as "tic-tac-toe".' })
      .optional(),
    name: z.string().trim().min(1),
    description: z.string().trim().min(1),
    /**
     * The version of the game for people, such as `1.2.0`. From version 4. The whole number in the
     * rules is another one: it says whether a saved match still fits.
     */
    version: gameVersion.optional(),
    /** The platform versions that the game supports. */
    platform: versionRange,
    /** The module whose default export is the game definition. Required before version 4. */
    rules: projectPath.optional(),
    /**
     * The clients of the game: the renderers in its `client` folder, or in packages. The first one is
     * the default. Without any, the Studio lists commands.
     */
    clients: z
      .array(rendererEntry)
      .refine((list) => new Set(list.map(({ name }) => name)).size === list.length, {
        error: 'Each client needs its own name.',
      })
      .optional(),
    /** The name of the client that a match opens in, when it is not the first one. From version 4. */
    defaultClient: z.string().trim().min(1).optional(),
    /** The old name of `clients`, refused with a message that says so. */
    renderers: z.never({ error: 'The field "renderers" is now called "clients".' }).optional(),
    /** The module whose default export is the list of bots from `defineBots`. */
    bots: projectPath.optional(),
    /** The module whose default export is the list from `defineMetrics`: what reports track. */
    metrics: projectPath.optional(),
    /** The module whose default export is the tutorial from `defineTutorial`. From version 4. */
    tutorial: projectPath.optional(),
    /** The name of `bots` before version 3. */
    agents: projectPath.optional(),
    /** The folder with images, sounds, and fonts. */
    assets: projectPath.optional(),
    /** An image of the game for lists and pages, in the folder of the assets. From version 4. */
    cover: projectPath.optional(),
    /** A wide image behind the page of the game, in the folder of the assets. From version 4. */
    background: projectPath.optional(),
    /**
     * The colors that the pieces of a player can have, at least one for each player. Before a match,
     * everybody chooses one. The first ones are for those who choose none. From version 4.
     */
    colors: pieceColorsSchema.optional(),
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
      .optional(),
    capabilities: z.array(capability).default([]),
    tags: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)).default([]),
  })
  .superRefine((manifest, context) => {
    const { manifestVersion, id, rules, bots, agents } = manifest;
    if (manifestVersion !== 4) {
      if (rules === undefined) {
        context.addIssue({
          code: 'custom',
          path: ['rules'],
          message: 'Expected the path of the rules, such as "core/src/rules/index.ts".',
        });
      }
      for (const name of [
        'version',
        'defaultClient',
        'cover',
        'background',
        'colors',
        'tutorial',
      ] as const) {
        if (manifest[name] === undefined) continue;
        context.addIssue({
          code: 'custom',
          path: ['manifestVersion'],
          message: `Set "manifestVersion" to 4 to use "${name}".`,
        });
      }
    }
    if (manifestVersion >= 3 && agents !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['agents'],
        message: 'The field "agents" is now called "bots".',
      });
    }
    if (manifestVersion < 3 && bots !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['manifestVersion'],
        message: 'Set "manifestVersion" to 3 to use "bots".',
      });
    }
    if (manifestVersion !== 1 && id === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['id'],
        message: 'This version of game.json needs "id", the ID of the game in its rules.',
      });
    }
    if (manifestVersion === 1 && id !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['manifestVersion'],
        message: 'Set "manifestVersion" to 3 to give the game an "id".',
      });
    }
  })
  // Every reader sees one name, whatever the version of the file.
  .transform(({ agents, bots = agents, ...manifest }) => ({
    ...manifest,
    // Before version 4, a game does not have what it does not name.
    ...(manifest.manifestVersion === 4
      ? {}
      : { clients: manifest.clients ?? [], guides: manifest.guides ?? [] }),
    ...(bots === undefined ? {} : { bots }),
  }));

/**
 * The content of `game.json`, as it is written.
 *
 * From version 2 it names the game ID, which must equal the one in the game definition. The rules
 * version and the player range are only in the game definition.
 */
export type WrittenManifest = z.infer<typeof manifestSchema>;

/**
 * What a game consists of: `game.json` with every part from its standard place filled in
 * (`completeManifest`). The first client is the default.
 */
export type GameManifest = Omit<
  WrittenManifest,
  'rules' | 'clients' | 'guides' | 'defaultClient'
> & {
  rules: string;
  clients: RendererEntry[];
  guides: { title: string; file: string }[];
};

/** One renderer in `game.json`. */
export type RendererEntry = z.infer<typeof rendererEntry>;

export type ManifestResult =
  | { readonly ok: true; readonly manifest: WrittenManifest }
  /** The message names every problem and the field that it is in. */
  | { readonly ok: false; readonly message: string };

/** Checks the parsed JSON of a `game.json` file. `completeManifest` checks the folder. */
export function parseManifest(json: unknown): ManifestResult {
  const result = manifestSchema.safeParse(json);
  return result.success
    ? { ok: true, manifest: result.data }
    : { ok: false, message: z.prettifyError(result.error) };
}
