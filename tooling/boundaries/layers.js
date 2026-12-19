/**
 * Which platform packages each package may import, and which npm packages it may use. With `node`,
 * it may also use the modules of Node.js. Packages are named without `@boardgame-studio/`, and the
 * check finds their folders in the workspace.
 *
 * A package that is missing here fails the check, so a new package always needs a decision.
 * The reasons for these limits are in docs/ADR/.
 */
export const layers = {
  // Core: runs anywhere, and knows nothing about rendering or hosting.
  sdk: { platform: [], npm: ['zod'] },
  'core-engine': { platform: ['sdk'], npm: ['zod'] },
  'runtime-headless': { platform: ['sdk', 'core-engine'], npm: [] },

  // The messages between the core of a game and its renderers. See ADR 8.
  'renderer-protocol': { platform: ['sdk'], npm: [] },

  // Presentation: the contract stands alone, and renderers see nothing else.
  'scene-contract': { platform: [], npm: ['zod'] },
  'scene-sdk': { platform: ['sdk', 'scene-contract'], npm: [] },
  'scene-pixi': { platform: ['scene-contract'], npm: ['pixi.js'] },
  // Small parts for renderers in HTML. It needs nothing of the platform.
  'renderer-kit-dom': { platform: [], npm: [] },
  // Small parts for renderers that draw with Pixi. It needs nothing of the platform either.
  'renderer-kit-pixi': { platform: [], npm: ['pixi.js'] },
  // The scene toolkit: an adapter and Pixi as a renderer of the protocol.
  'scene-renderer': {
    platform: ['sdk', 'scene-contract', 'scene-sdk', 'scene-pixi', 'renderer-protocol'],
    npm: [],
  },
  'runtime-local': {
    platform: ['sdk', 'core-engine', 'renderer-protocol'],
    npm: [],
  },

  // The messages between the parts of the Studio.
  'studio-protocol': { platform: ['sdk', 'core-engine'], npm: [] },

  // Runs in Node.js, and never loads the code of a game itself.
  'studio-cli': {
    platform: ['sdk', 'studio-protocol'],
    npm: ['semver', 'vite'],
    node: true,
  },

  // For the tests of games and of other packages.
  'core-testkit': {
    platform: ['sdk', 'core-engine', 'runtime-headless', 'scene-contract', 'scene-sdk'],
    npm: [],
  },
  // Tiny games for the tests of the platform, so that they need no example game. No package may
  // import them; only tests do.
  'core-test-games': { platform: ['sdk'], npm: [] },
  'renderer-testkit': {
    platform: ['scene-contract', 'renderer-protocol'],
    npm: [],
  },
};

/**
 * The folders of an example game, and what each may import: platform packages, its own other
 * folders, and the levels of plugins. The rules of a game stay independent of pictures.
 */
export const gameLayers = {
  rules: { platform: ['sdk'], folders: [], levels: ['core'] },
  presentation: {
    platform: ['sdk', 'scene-contract', 'scene-sdk'],
    folders: ['rules'],
    levels: ['core', 'scene'],
  },
  agents: { platform: ['sdk'], folders: ['rules'], levels: ['core'] },
};

/**
 * The packages of a game in the layout of ADR 9, by their folder in the game: its core, the shared
 * parts of its renderers, and a renderer for each technology. Each may import platform packages,
 * npm packages, other packages of the same game, and levels of plugins. The core knows no
 * renderer, and the shared parts know no technology of pictures.
 */
export const gamePackages = {
  core: { platform: ['sdk'], npm: [], game: [], levels: ['core'] },
  'renderers/shared': { platform: ['sdk'], npm: [], game: ['core'], levels: ['core'] },
  'renderers/scene': {
    platform: ['sdk', 'scene-contract', 'scene-sdk'],
    npm: [],
    game: ['core', 'renderers/shared'],
    levels: ['core', 'scene'],
  },
  'renderers/dom': {
    platform: ['renderer-kit-dom', 'renderer-protocol'],
    npm: [],
    game: ['core', 'renderers/shared'],
    levels: ['core', 'dom'],
  },
  'renderers/pixi': {
    platform: ['renderer-kit-pixi', 'renderer-protocol'],
    npm: ['pixi.js'],
    game: ['core', 'renderers/shared'],
    levels: ['core', 'pixi'],
  },
};

/**
 * The levels of a plugin, as its plugin.json lists them, and what each may import: platform
 * packages, npm packages, and other levels of the same plugin or of other plugins. A level that is
 * not here may import only `core`.
 */
export const pluginLevels = {
  core: { platform: ['sdk'], npm: [], levels: [] },
  scene: { platform: ['sdk', 'scene-contract', 'scene-sdk'], npm: [], levels: ['core'] },
  dom: { platform: ['renderer-kit-dom', 'renderer-protocol'], npm: [], levels: ['core'] },
  pixi: {
    platform: ['renderer-kit-pixi', 'renderer-protocol'],
    npm: ['pixi.js'],
    levels: ['core'],
  },
};
