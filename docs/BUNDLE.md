# The game bundle

`bgs build` turns a game folder into a **bundle**: one folder that holds everything a host needs to run the game, without Vite, Node.js or the source. The decision is [decisions/bundles.md](decisions/bundles.md). This page describes version 3 of the format.

```sh
bgs build games/hearts                # writes games/hearts/.bgs/0.3.0/build
bgs build games/hearts --out bundle   # writes ./bundle
bgs build games/hearts --minor        # with the next minor version, without the question
```

The build checks the game as `bgs dev` does, builds it, and then does what a host does: it reads the bundle, checks every hash, loads the rules and the bots, and plays one match. Each bot makes one of the first moves, and random moves play the rest. A game that does not list its moves is played by its first bot. The same sources and the same version of the tools give the same bytes.

## The layout

```text
bundle/
├── manifest.json
├── rules.js
├── bots.js              # only when the game has bots
├── metrics.js           # only when the game has metrics
├── tutorial.js          # only when the game has a tutorial
├── clients/
│   └── <client>/        # one folder for each client of the game
│       ├── index.js
│       └── …            # its other chunks
└── assets/
    ├── …                # the files of the game, under their asset IDs
    ├── <plugin>/…       # the files of its plugins: `playing-cards:back` is `playing-cards/back`
    └── guides/…         # the guides of the game, with their paths
```

- `rules.js` is one ES module with no imports. It holds the rules, the SDK, the `core` levels of the plugins, and every package that the rules import. Its default export is the game definition, and it may export `describeEvent`.
- `bots.js` is one ES module whose only import is `./rules.js`, so that bots and rules share one copy of the game. Its default export is the list of `defineBots`.
- `metrics.js` is one ES module without imports: what the reports of matches track, as the list of `defineMetrics`. The field `metrics` of the manifest is only there when the game has it.
- `tutorial.js` is one ES module without imports, with the result of `defineTutorial`. `teachGame` of the SDK turns the rules and the tutorial into a game that a host plays like any other. The field `tutorial` of the manifest is only there when the game has it. A host from before 0.1.0-next.23 refuses a bundle with this field.
- Each client is built into its own folder. The default export of `index.js` is the renderer. A client for the browser may have more chunks, and a client for the terminal is one module. Styles come from the code of a client: a bundle holds no CSS files yet.
- The folder name of a client comes from its name: `Pixi` is `clients/pixi`.

## `manifest.json`

| Field                             | What it holds                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `bundleVersion`                   | `3`. A host also reads versions 1 and 2, and refuses a version that it does not know |
| `version`                         | From `game.json`, such as `1.2.0`. The field is only there when the game has it      |
| `id`, `rulesVersion`, `players`   | From the game definition                                                             |
| `name`, `description`, `platform` | From `game.json`                                                                     |
| `plugins`                         | The `id`, `package` and installed `version` of each plugin                           |
| `rules`, `bots`                   | `rules.js`, and `bots.js` or `null`                                                  |
| `clients`                         | The `name`, `kind` and `entry` of each client, with the default first                |
| `assets`                          | The file of each asset, by its ID                                                    |
| `cover`, `background`             | The files of these two images, which are also assets, or `null`                      |
| `colors`                          | The colors that the pieces can have, only when `game.json` has them                  |
| `guides`, `capabilities`, `tags`  | The guides at their place in the bundle, and the others from `game.json`             |
| `files`                           | Every other file of the bundle, with its SHA-256 hash as `sha256-<base64>`           |
| `contentHash`                     | The hash of the rest of the manifest, written as JSON with sorted keys               |

The content hash covers the whole manifest, so a new description gives a new build, also when no file has changed. `contentOfBundle` of the SDK gives the text to hash. In versions 1 and 2 the hash covers only `files`.

`parseBundleManifest` of the SDK checks a manifest. `nameBundle` names a bundle by its game, version and content hash, such as `hearts@1.2.0+taA5U5MG9qHs`. A game without a `version` has its rules version there: `hearts@1+taA5U5MG9qHs`.

## The sandbox

Rules and bots run with only the globals of ECMAScript. The build refuses:

- an import of Node.js, such as `node:fs`;
- a global of a browser, of Node.js, of the network or of the clock, such as `document`, `process`, `fetch`, `setTimeout` or `performance`, also through `globalThis`.

The message names the file or the package that uses it. A module may use such a global when it checks it with `typeof` first, as libraries do that work in several hosts, because without the global it still runs. The rules and bots may not load code with `import()` either.

## Which source a build came from

A build in the default folder also writes `build-source.json` beside the bundle, such as `.bgs/0.3.0/build-source.json`. It has the `contentHash` of the bundle, and in `files` the hash of each file of the game folder that the build used: `game.json`, the modules, the assets and guides, and each `package.json` and `tsconfig.json` that applies to them. Tests are not in it. A new file in one of its `folders` counts as a change too, also when the folder did not exist: these are the standard places that the game does not use yet. A host that gets the whole game folder compares these hashes to tell whether the build is out of date, which file times cannot tell after a branch switch. When its `contentHash` is of another bundle, it says nothing.

Its `compareWith` is for the next build: the version, the players, the version of the rules and the options, so that `bgs build` can say when a change needs a major version. `findBreakingChanges` of the SDK compares them, and the platform uses it too.

It is not a part of the bundle: sources that differ in a comment give the same bundle, and the names of the source files are not for players.

## Loading a bundle

A host reads `manifest.json`, checks it and the hash of every file, refuses a file that the manifest does not list, imports `rules.js` and `bots.js`, and gives them to `checkGame` of `studio-protocol`, as the dev server does with a folder. `readBundle` of `studio-project` does the checks in Node.js.

Version 1 had `agents` and `agents.js` in place of `bots` and `bots.js`, and its bots were the exports of that module. Version 2 had no `cover` and no `background`. `parseBundleManifest` turns such manifests into version 3, and `findBots` reads both kinds of module.

A host that must not run the code of a game itself asks a sandbox for its bots, options, metrics and tutorial: `describe` of a `GameExecutionProvider`, checked with `checkDescription`. To play the tutorial, the host gives the text of `tutorial.js` with the bundle and sets `tutorial: true` in every step of the match. `checkStepResult` then expects the game `getTutorialId(id)`. The report of a match comes from `report` in the same way, checked with `checkReport`.

## Playing a bundle in the Studio

```sh
bgs dev games/hearts/.bgs/0.3.0/build
```

The local server opens a bundle as it opens a game folder, and the Studio can keep one in its list. It serves the files of the bundle as they are, and the page of the game uses the SDK of `bgs`. The header shows the name of the bundle instead of the commit. A bundle does not change, so the Studio does not watch it. Matches in a bundle in its default folder go to the folder of its version, as those of the game itself. Any other bundle keeps them in a `.bgs` of its own, which the hashes leave out.

The games repository builds the bundle of every reference game in its CI. The template test builds the bundle of a new game outside the repository, and plays a whole match with it in the Studio.
