import { gameLayers, layers } from './layers.js';

const SCOPE = '@boardgame-studio';
const GAMES = '^packages/game-examples';
const PLUGINS = '^packages/plugins';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const anyOf = (items) => `(?:${items.map(escape).join('|')})`;

/** Matches an npm package in node_modules, or by its name when it is not installed. */
const npm = (names) =>
  names.flatMap((name) => [`^${escape(name)}(?:/|$)`, `node_modules/${escape(name)}(?:/|$)`]);

/** Matches some folders of every plugin, by its source, its build, or the name of its entry. */
const plugins = (folders) => [
  `${PLUGINS}/[^/]+/(?:src|dist)/${anyOf(folders)}/`,
  `^(?:node_modules/)?${SCOPE}/[^/]+/${anyOf(folders)}$`,
];

/** Rules that do not depend on where the packages are. */
const fixedRules = [
  {
    name: 'game-folder',
    comment: `Code in a game or a plugin belongs in one of: ${Object.keys(gameLayers).join(', ')}.`,
    severity: 'error',
    from: {
      path: `^packages/(?:game-examples|plugins)/[^/]+/src/`,
      pathNot: `^packages/(?:game-examples|plugins)/[^/]+/src/${anyOf(Object.keys(gameLayers))}/`,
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
  {
    name: 'platform-imports-plugin',
    comment: 'The platform works without any plugin.',
    severity: 'error',
    from: { path: '^(?:apps|packages)/.*/src/', pathNot: `${GAMES}/|${PLUGINS}/` },
    to: { path: `${PLUGINS}/` },
  },
  {
    name: 'no-circular',
    comment: 'Circular imports hide unclear responsibilities.',
    severity: 'error',
    from: {},
    to: { circular: true },
  },
];

/**
 * The rules for a workspace. `folders` gives the folder of each package, by its name without the
 * scope. A package that is not there is expected in `packages/<name>`.
 */
export function createForbidden(folders = new Map()) {
  const folderOf = (name) => folders.get(name) ?? `packages/${name}`;

  /** Matches a platform package by its folder, or by its name when it is not installed. */
  const platform = (names) =>
    names.map(
      (name) =>
        `^(?:${escape(folderOf(name))}|node_modules/${SCOPE}/${escape(name)}|${SCOPE}/${escape(name)})(?:/|$)`,
    );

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

  const createFolderRules = (kind, place) =>
    Object.entries(gameLayers).map(([folder, { platform: allowed, folders: others }]) => ({
      name: `${kind}:${folder}`,
      comment: `The src/${folder} of a ${kind} may import only: ${[...allowed, ...others].join(', ')}, and the same folders of plugins.`,
      severity: 'error',
      from: { path: `${place}/([^/]+)/src/${folder}/` },
      to: {
        pathNot: [
          `${place}/$1/src/${anyOf([folder, ...others])}/`,
          ...plugins([folder, ...others]),
          ...platform(allowed),
        ],
      },
    }));

  return [
    ...layerRules,
    ...createFolderRules('game', GAMES),
    ...createFolderRules('plugin', PLUGINS),
    ...fixedRules,
  ];
}
