import { gameLayers, layers } from './layers.js';

const SCOPE = '@boardgame-studio';
const GAMES = '^packages/game-examples';
const PLUGINS = '^packages/plugins';

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const anyOf = (items) => `(?:${items.map(escape).join('|')})`;

/** Matches a platform package by its folder, or by its name when it is not installed. */
const platform = (names) =>
  names.map((name) => `^(?:packages/|node_modules/${SCOPE}/|${SCOPE}/)${escape(name)}(?:/|$)`);

/** Matches an npm package in node_modules, or by its name when it is not installed. */
const npm = (names) =>
  names.flatMap((name) => [`^${escape(name)}(?:/|$)`, `node_modules/${escape(name)}(?:/|$)`]);

const layerRules = Object.entries(layers).map(
  ([folder, { platform: allowed, npm: external, node = false }]) => ({
    name: `layer:${folder}`,
    comment: `${folder} may import only: ${[...allowed, ...external].join(', ') || 'its own files'}.`,
    severity: 'error',
    from: { path: `^${escape(folder)}/src/` },
    to: {
      pathNot: [`^${escape(folder)}/src/`, ...platform(allowed), ...npm(external)],
      ...(node && { dependencyTypesNot: ['core'] }),
    },
  }),
);

/** Matches some folders of every plugin, by its source, its build, or the name of its entry. */
const plugins = (folders) => [
  `${PLUGINS}/[^/]+/(?:src|dist)/${anyOf(folders)}/`,
  `^(?:node_modules/)?${SCOPE}/[^/]+/${anyOf(folders)}$`,
];

const createFolderRules = (kind, place) =>
  Object.entries(gameLayers).map(([folder, { platform: allowed, folders }]) => ({
    name: `${kind}:${folder}`,
    comment: `The src/${folder} of a ${kind} may import only: ${[...allowed, ...folders].join(', ')}, and the same folders of plugins.`,
    severity: 'error',
    from: { path: `${place}/([^/]+)/src/${folder}/` },
    to: {
      pathNot: [
        `${place}/$1/src/${anyOf([folder, ...folders])}/`,
        ...plugins([folder, ...folders]),
        ...platform(allowed),
      ],
    },
  }));

export const forbidden = [
  ...layerRules,
  ...createFolderRules('game', GAMES),
  ...createFolderRules('plugin', PLUGINS),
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
    from: { path: '^(?:apps|packages)/[^/]+/src/' },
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
