import { gameLayers, gamePackages, layers, pluginLevels } from './layers.js';

const SCOPE = '@boardgame-studio';
const GAMES = '^packages/game-examples';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const anyOf = (items) => `(?:${items.map(escape).join('|')})`;

/** Matches an npm package in node_modules, or by its name when it is not installed. */
const npm = (names) =>
  names.flatMap((name) => [`^${escape(name)}(?:/|$)`, `node_modules/${escape(name)}(?:/|$)`]);

/**
 * The rules for a workspace.
 *
 * - `folders` gives the folder of each package, by its name without the scope. A package that is
 *   not there is expected in `packages/<name>`.
 * - `plugins` lists the plugins of the workspace, with their folders and the levels that their
 *   plugin.json names. The names of the folders do not matter.
 */
export function createForbidden(folders = new Map(), plugins = []) {
  const folderOf = (name) => folders.get(name) ?? `packages/${name}`;

  /** Matches a platform package by its folder, or by its name when it is not installed. */
  const platform = (names) =>
    names.map(
      (name) =>
        `^(?:${escape(folderOf(name))}|node_modules/${SCOPE}/${escape(name)}|${SCOPE}/${escape(name)})(?:/|$)`,
    );

  /**
   * Matches some levels of every plugin: by its source or its build in the workspace, and by the
   * subpath of any package that is not installed.
   */
  const pluginLevelPaths = (levels) => [
    ...plugins.map(({ folder }) => `^${escape(folder)}/(?:src|dist)/${anyOf(levels)}/`),
    `^(?:node_modules/)?@[^/]+/[^/]+/${anyOf(levels)}$`,
    `^(?:node_modules/)?[^/@][^/]*/${anyOf(levels)}$`,
  ];

  const layerRules = Object.entries(layers).map(
    ([name, { platform: allowed, npm: external, node = false }]) => ({
      name: `layer:${name}`,
      comment: `${name} may import only: ${[...allowed, ...external].join(', ') || 'its own files'}.`,
      severity: 'error',
      from: { path: `^${escape(folderOf(name))}/src/` },
      to: {
        pathNot: [`^${escape(folderOf(name))}/src/`, ...platform(allowed), ...npm(external)],
        ...(node && { dependencyTypesNot: ['core'] }),
      },
    }),
  );

  const gameRules = Object.entries(gameLayers).map(
    ([folder, { platform: allowed, folders: others, levels }]) => ({
      name: `game:${folder}`,
      comment: `The src/${folder} of a game may import only: ${[...allowed, ...others].join(', ')}, and the plugin levels ${levels.join(', ')}.`,
      severity: 'error',
      from: { path: `${GAMES}/([^/]+)/src/${folder}/` },
      to: {
        pathNot: [
          `${GAMES}/$1/src/${anyOf([folder, ...others])}/`,
          ...pluginLevelPaths(levels),
          ...platform(allowed),
        ],
      },
    }),
  );

  const gamePackageRules = Object.entries(gamePackages).map(
    ([folder, { platform: allowed, npm: external, game, levels }]) => ({
      name: `game:${folder}`,
      comment: `The ${folder} of a game may import only: ${[...allowed, ...external, ...game].join(', ')}, and the plugin levels ${levels.join(', ')}.`,
      severity: 'error',
      from: { path: `${GAMES}/([^/]+)/${escape(folder)}/src/` },
      to: {
        pathNot: [
          `${GAMES}/$1/${escape(folder)}/src/`,
          ...game.map((other) => `${GAMES}/$1/${escape(other)}/(?:src|dist)/`),
          ...pluginLevelPaths(levels),
          ...platform(allowed),
          ...npm(external),
        ],
      },
    }),
  );

  const pluginRules = plugins.flatMap(({ folder, levels }) =>
    levels.map((level) => {
      const known = pluginLevels[level] ?? { platform: [], npm: [], levels: ['core'] };
      const reach = [level, ...known.levels];
      return {
        name: `plugin:${level}`,
        comment: `The level ${level} of a plugin may import only: ${[...known.platform, ...known.npm].join(', ') || 'nothing of the platform'}, and the plugin levels ${reach.join(', ')}.`,
        severity: 'error',
        from: { path: `^${escape(folder)}/src/${escape(level)}/` },
        to: {
          pathNot: [...pluginLevelPaths(reach), ...platform(known.platform), ...npm(known.npm)],
        },
      };
    }),
  );

  const pluginFolderRules = plugins.map(({ folder, levels }) => ({
    name: 'plugin-folder',
    comment: `The code of a plugin belongs in one of the levels of its plugin.json: ${levels.join(', ')}.`,
    severity: 'error',
    from: { path: `^${escape(folder)}/src/`, pathNot: `^${escape(folder)}/src/${anyOf(levels)}/` },
    to: {},
  }));

  const pluginFolders = plugins.map(({ folder }) => escape(folder));
  const fixedRules = [
    {
      name: 'game-folder',
      comment: `Code in a game belongs in one of: ${Object.keys(gameLayers).join(', ')}.`,
      severity: 'error',
      from: {
        path: `${GAMES}/[^/]+/src/`,
        pathNot: `${GAMES}/[^/]+/src/${anyOf(Object.keys(gameLayers))}/`,
      },
      to: {},
    },
    {
      name: 'app-imports-game',
      comment: 'Applications load games at run time and must not know a specific game.',
      severity: 'error',
      from: { path: '^apps/[^/]+/src/' },
      to: { path: `${GAMES}/` },
    },
    ...(pluginFolders.length === 0
      ? []
      : [
          {
            name: 'platform-imports-plugin',
            comment: 'The platform works without any plugin.',
            severity: 'error',
            from: { path: '^(?:apps|packages)/.*/src/', pathNot: `${GAMES}/` },
            to: { path: `^(?:${pluginFolders.join('|')})/` },
          },
        ]),
    {
      name: 'no-circular',
      comment: 'Circular imports hide unclear responsibilities.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ];

  return [
    ...layerRules,
    ...gameRules,
    ...gamePackageRules,
    ...pluginRules,
    ...pluginFolderRules,
    ...fixedRules,
  ];
}
