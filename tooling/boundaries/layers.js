/**
 * Which platform packages each package may import, and which npm packages it may use. With `node`,
 * it may also use the modules of Node.js. Packages are named without `@boardgame-studio/`, and the
 * check finds their folders in the workspace.
 *
 * A package that is missing here fails the check, so a new package always needs a decision.
 * The reasons for these limits are in docs/decisions/.
 */
export const layers = {
  // Core: runs anywhere, and knows nothing about rendering or hosting.
  sdk: { platform: [], npm: ['zod'] },
  'core-engine': { platform: ['sdk'], npm: ['zod'] },
  'runtime-headless': { platform: ['sdk', 'core-engine'], npm: [] },
  // Many matches of one experiment. No Node.js, so that a sandbox can run it too.
  'runtime-batch': {
    platform: ['sdk', 'core-engine', 'runtime-headless', 'runtime-sandbox'],
    npm: [],
  },
  // The contract for running a bundle's steps in a sandbox (docs/decisions/bundles.md). No Cloudflare, no Node.js.
  'runtime-sandbox': { platform: ['sdk', 'core-engine'], npm: [] },
  // Runs bundles in Node.js worker threads, for local and self-hosted servers.
  'runtime-sandbox-node': { platform: ['runtime-sandbox'], npm: [], node: true },

  // The messages between the core of a game and its renderers. See docs/decisions/clients.md.
  'renderer-protocol': { platform: ['sdk'], npm: [] },

  // Small parts for clients. A kit uses only the protocol, which every client imports anyway, for
  // the text helpers that must say the same words in each client.
  'renderer-kit-dom': { platform: ['renderer-protocol'], npm: [] },
  'renderer-kit-pixi': { platform: ['renderer-protocol'], npm: ['pixi.js'] },
  'renderer-kit-terminal': { platform: ['renderer-protocol'], npm: [] },
  'runtime-local': {
    platform: ['sdk', 'core-engine', 'renderer-protocol'],
    npm: [],
  },
  // Plays a hosted match in a browser: a renderer session over a WebSocket. Knows no server.
  'runtime-remote': { platform: ['renderer-protocol'], npm: [] },

  // The messages between the parts of the Studio.
  // It also checks the modules of a game, and so knows the version of the renderer protocol.
  'studio-protocol': { platform: ['sdk', 'core-engine', 'renderer-protocol'], npm: [] },

  // The page around a running game. The Studio app and `bgs dev` show it. What only one of them can
  // do comes from outside (host.ts).
  'studio-pages': {
    platform: ['sdk', 'core-engine', 'runtime-batch', 'studio-protocol'],
    npm: [
      'react',
      'react-dom',
      'radix-ui',
      'lucide-react',
      // The look and the small parts, from the repository of the Studio. It knows nothing of the core.
      '@boardgame-studio/design-system',
    ],
  },

  // The model of a game project on disk: game.json, plugins, clients and the library of folders.
  // It runs in Node.js, and never loads the code of a game.
  'studio-project': {
    platform: ['sdk', 'studio-protocol'],
    npm: ['semver'],
    node: true,
  },

  // The commands and the servers. It reads projects only through studio-project, and never loads
  // the code of a game itself.
  'studio-cli': {
    // It also runs a match in the terminal, with a renderer of the protocol.
    platform: [
      'sdk',
      'core-engine',
      'studio-protocol',
      'studio-project',
      'renderer-protocol',
      'runtime-local',
      'runtime-headless',
      'runtime-batch',
    ],
    // Only the local server calls Anthropic, so a key never reaches a page.
    npm: ['vite', '@anthropic-ai/sdk'],
    node: true,
  },

  // For the tests of games and of other packages.
  'core-testkit': {
    platform: ['sdk', 'core-engine', 'runtime-headless'],
    npm: [],
  },
  // Tiny games for the tests of the platform, so that they need no example game. No package may
  // import them; only tests do.
  'core-test-games': { platform: ['sdk'], npm: [] },
  'renderer-testkit': { platform: ['renderer-protocol'], npm: [] },
};

/**
 * The levels of a plugin, as its plugin.json lists them, and what each may import: platform
 * packages, npm packages, and other levels of the same plugin or of other plugins. A level that is
 * not here may import only `core`.
 */
export const pluginLevels = {
  core: { platform: ['sdk'], npm: [], levels: [] },
  dom: { platform: ['renderer-kit-dom', 'renderer-protocol'], npm: [], levels: ['core'] },
  pixi: {
    platform: ['renderer-kit-pixi', 'renderer-protocol'],
    npm: ['pixi.js'],
    levels: ['core'],
  },
  playcanvas: { platform: ['renderer-protocol'], npm: ['playcanvas'], levels: ['core'] },
  audio: { platform: ['renderer-protocol'], npm: [], levels: ['core'] },
};
