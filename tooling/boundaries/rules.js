import { gameLayers, layers } from './layers.js';

const SCOPE = '@boardgame-studio';
const GAMES = '^packages/game-examples';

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

const gameRules = Object.entries(gameLayers).map(([folder, { platform: allowed, folders }]) => ({
  name: `game:${folder}`,
  comment: `A game's src/${folder} may import only: ${[...allowed, ...folders].join(', ')}.`,
  severity: 'error',
  from: { path: `${GAMES}/([^/]+)/src/${folder}/` },
  to: {
    pathNot: [`${GAMES}/$1/src/${anyOf([folder, ...folders])}/`, ...platform(allowed)],
  },
}));

export const forbidden = [
  ...layerRules,
  ...gameRules,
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
  {
    name: 'no-circular',
    comment: 'Circular imports hide unclear responsibilities.',
    severity: 'error',
    from: {},
    to: { circular: true },
  },
];
