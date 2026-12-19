/**
 * Which platform packages each package may import, and which npm packages it may use. With `node`,
 * it may also use the modules of Node.js.
 *
 * A package that is missing here fails the check, so a new package always needs a decision.
 * The reasons for these limits are in docs/ADR/.
 */
export const layers = {
  // Core: runs anywhere, and knows nothing about rendering or hosting.
  'packages/game-sdk': { platform: [], npm: ['zod'] },
  'packages/state-engine': { platform: ['game-sdk'], npm: ['zod'] },
  'packages/runtime-headless': { platform: ['game-sdk', 'state-engine'], npm: [] },

  // The messages between the core of a game and its renderers. See ADR 8.
  'packages/renderer-protocol': { platform: ['game-sdk'], npm: [] },

  // Presentation: the contract stands alone, and renderers see nothing else.
  'packages/presentation-contract': { platform: [], npm: ['zod'] },
  'packages/presentation-sdk': { platform: ['game-sdk', 'presentation-contract'], npm: [] },
  'packages/renderer-pixi': { platform: ['presentation-contract'], npm: ['pixi.js'] },
  // Small parts for renderers in HTML. It needs nothing of the platform.
  'packages/dom-kit': { platform: [], npm: [] },
  // The scene toolkit: an adapter and Pixi as a renderer of the protocol.
  'packages/scene-renderer': {
    platform: [
      'game-sdk',
      'presentation-contract',
      'presentation-sdk',
      'renderer-pixi',
      'renderer-protocol',
    ],
    npm: [],
  },
  'packages/runtime-local': {
    platform: ['game-sdk', 'state-engine', 'renderer-protocol'],
    npm: [],
  },

  // The messages between the parts of the Studio.
  'packages/studio-protocol': { platform: ['game-sdk', 'state-engine'], npm: [] },

  // Runs in Node.js, and never loads the code of a game itself.
  'packages/cli': {
    platform: ['game-sdk', 'studio-protocol'],
    npm: ['semver', 'vite'],
    node: true,
  },

  // For the tests of games and of other packages.
  'packages/testkit': {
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
  'packages/game-examples/gem-rivals/renderers/dom': {
    platform: [
      'dom-kit',
      'renderer-protocol',
      'game-examples/gem-rivals/src/rules',
      'game-examples/gem-rivals/dist/rules',
      'example-gem-rivals',
    ],
    npm: [],
  },
  'packages/renderer-testkit': {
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
