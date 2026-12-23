# 13. The game bundle: what `bgs build` writes, and what a host runs

- Status: Accepted
- Date: 2026-12-20
- Updated: 2026-12-23. Bundle version 2 says `bots` where this record says `agents` (core#88)
- Changes: [ADR 5](0005-game-projects.md)

## Context

A game exists only as a source folder. The Studio loads it through Vite, with TypeScript, `node_modules` and the plugins that the folder installed. [ADR 11](0011-open-core.md) says that the platform stores and runs only game bundles, never source folders, and that rules and agents run in a sandbox without Node.js, the DOM or the network.

So the platform needs one artifact per version of a game that:

- has an identity: the game, the version of its rules, and a hash of its content;
- runs its rules and agents with no module resolution, no TypeScript and no installed packages;
- carries the clients and the assets, so that a player's browser can show the game;
- names what it was built against: the SDK range and the plugins with their versions.

The bundle is a contract between repositories. Designers build it with the open core, and the closed platform runs it. A change to its format is a change across repositories.

## Decision

### `bgs build`

`bgs build [folder] [--out <folder>]` checks the game like `bgs dev` does, builds it, and writes the bundle to a folder, by default `.bgs/bundle` in the game folder. The same sources give the same bytes: no timestamps, sorted file lists, and fixed build settings.

### The layout

```text
bundle/
├── manifest.json
├── rules.js
├── agents.js            # only when the game has agents
├── clients/
│   └── <client>/        # one folder for each client of game.json
│       ├── index.js
│       └── …            # its other chunks and styles
└── assets/
    └── …                # the files of the game and of its plugins
```

### `manifest.json`

```json
{
  "bundleVersion": 1,
  "id": "hearts",
  "rulesVersion": 3,
  "name": "Hearts",
  "description": "…",
  "players": { "min": 3, "max": 4 },
  "platform": "^0.4.0",
  "plugins": [
    {
      "id": "playing-cards",
      "package": "@boardgame-studio/plugin-playing-cards",
      "version": "0.4.0"
    }
  ],
  "rules": "rules.js",
  "agents": "agents.js",
  "clients": [{ "name": "Pixi", "kind": "browser", "entry": "clients/pixi/index.js" }],
  "assets": { "card-back": "assets/card-back.svg" },
  "guides": [{ "title": "Rules", "file": "assets/guides/rules.md" }],
  "files": { "rules.js": "sha256-…", "clients/pixi/index.js": "sha256-…" },
  "contentHash": "sha256-…"
}
```

- `bundleVersion` is the version of this format. A host refuses a version that it does not know, with a message that names both.
- `id`, `name`, `description`, `platform`, the clients and the guides come from `game.json`. `rulesVersion` and `players` come from the game definition.
- `files` lists every other file of the bundle with its SHA-256 hash. `contentHash` is the SHA-256 hash of `files`, written as sorted JSON. It names the bundle: `hearts@3+<first 12 characters of the hash>`.
- `manifest.json` has its own schema in the SDK, next to the schema of `game.json`, and `parseBundleManifest` checks it.

### `rules.js` and `agents.js`

- `rules.js` is one ES module with no imports at all. It contains the rules, the SDK, the `core` levels of the plugins, and every package that the rules import. Its default export is the game definition, and it may export `describeEvent`, as the rules module does today.
- `agents.js` is one ES module whose only import is `./rules.js`, so that agents and rules share one copy of the game. Its exports are the agents.
- Both must run with only the globals of ECMAScript. The build refuses an import of Node.js, of the DOM or of the network, and says which module asked for it. (That check is part of #144.)

### The clients and the assets

- Each client of kind `browser` is built with Vite into its own folder. `index.js` is an ES module whose default export is the renderer, as the module of a client is today. The client finds pictures by asset ID through the host, so it holds no addresses.
- Each client of kind `terminal` is one ES module, built like `rules.js`.
- `assets/` holds the files of the game and of its plugins, under the asset IDs that `listAssets` gives today. Guides are copied there too.

### Loading a bundle

A host reads `manifest.json`, checks it, checks every hash, imports `rules.js` and `agents.js`, and gives the modules to `checkGame` of `studio-protocol`, as the dev server does with a folder. The local server can open a bundle as well as a folder, so the bundle is played every day: the template test and `pnpm test:games` build and play a bundle of each game.

## Consequences

- The platform needs no Node.js modules, TypeScript or package manager to run a game. It stores files and checks hashes.
- A game always carries its own copy of the SDK in `rules.js`. Two games can use different SDK versions on one server without a conflict.
- The rules of a bundle cannot read files or the network, so a designer finds out at `bgs build`, on their own computer, and not when they publish.
- `contentHash` gives the platform a stable name for a version, for saved matches, replays and simulation reports.
- Saved matches and reports can name the bundle they were played with, next to the rules version.
- Building takes some seconds, so the Studio keeps loading the source folder while a designer works. The bundle is for testing a release and for publishing.

## Alternatives considered

- **Ship the source folder and install it on the server.** The platform would run a package manager and TypeScript for every game, with the network open during the install.
- **One file for the whole game** (rules, agents, clients and assets in one archive). It is simpler to move, but the platform must unpack it to serve the clients, and the rules would sit next to large pictures in every sandbox.
- **Rules that import the SDK from the host.** Bundles would be smaller, but every game would run on the host's SDK, so an update of the platform could change a published game.
- **A zip file as the format.** A folder is easier to test and to inspect. A transport can still pack it, and the hashes stay the same.
