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
  'game-sdk': { platform: [], npm: ['zod'] },
  'state-engine': { platform: ['game-sdk'], npm: ['zod'] },
  'runtime-headless': { platform: ['game-sdk', 'state-engine'], npm: [] },

  // The messages between the core of a game and its renderers. See ADR 8.
  'renderer-protocol': { platform: ['game-sdk'], npm: [] },

  // Presentation: the contract stands alone, and renderers see nothing else.
  'presentation-contract': { platform: [], npm: ['zod'] },
  'presentation-sdk': { platform: ['game-sdk', 'presentation-contract'], npm: [] },
  'renderer-pixi': { platform: ['presentation-contract'], npm: ['pixi.js'] },
  // Small parts for renderers in HTML. It needs nothing of the platform.
  'dom-kit': { platform: [], npm: [] },
  // The scene toolkit: an adapter and Pixi as a renderer of the protocol.
  'scene-renderer': {
    platform: [
      'game-sdk',
      'presentation-contract',
      'presentation-sdk',
      'renderer-pixi',
      'renderer-protocol',
    ],
    npm: [],
  },
  'runtime-local': {
    platform: ['game-sdk', 'state-engine', 'renderer-protocol'],
    npm: [],
  },

  // The messages between the parts of the Studio.
  'studio-protocol': { platform: ['game-sdk', 'state-engine'], npm: [] },

  // Runs in Node.js, and never loads the code of a game itself.
  cli: {
    platform: ['game-sdk', 'studio-protocol'],
    npm: ['semver', 'vite'],
    node: true,
  },

  // For the tests of games and of other packages.
  testkit: {
    platform: [
      'game-sdk',
      'state-engine',
      'runtime-headless',
      'presentation-contract',
      'presentation-sdk',
    ],
    npm: [],
  },
  // A renderer of an example game, in its own package: the types of the core, and the DOM kit.
  'example-gem-rivals-dom': {
    platform: ['dom-kit', 'renderer-protocol', 'example-gem-rivals'],
    npm: [],
  },
  'renderer-testkit': {
    platform: ['presentation-contract', 'renderer-protocol'],
    npm: [],
  },
};

/**
 * Games and plugins import the platform by folder, so that rules stay independent of pictures. They
 * can import the same folders of a plugin as of their own.
 */
export const gameLayers = {
  rules: { platform: ['game-sdk'], folders: [] },
  presentation: {
    platform: ['game-sdk', 'presentation-contract', 'presentation-sdk'],
    folders: ['rules'],
  },
  agents: { platform: ['game-sdk'], folders: ['rules'] },
};
