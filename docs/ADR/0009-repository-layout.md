# 9. The folders and names show who owns what

- Status: Accepted
- Date: 2026-12-19
- Changes: [ADR 5](0005-game-projects.md), [ADR 7](0007-plugins.md)
- Changed by: [ADR 10](0010-no-scene-toolkit.md)

## Context

[ADR 8](0008-renderer-owns-experience.md) splits a game into a core and its renderers. The repository does not show that split yet:

- All platform packages lie side by side in `packages/`. Their names do not say which group they belong to. `presentation-sdk`, `renderer-pixi` and `scene-renderer` all belong to the scene toolkit, but nothing tells you that.
- A game example mixes its rules and its pictures in one package (`src/rules`, `src/presentation`). A second renderer can only be nested inside it.
- A plugin is one package with `rules` and `presentation` folders. A game that wants only the mechanics also installs Pixi.
- The example games live among the platform packages, and import its source through aliases. An outside developer cannot work that way.

The examples should show how a game is built from scratch. Later they move to a repository of their own. Plugins should be possible from anyone, not only from us.

## Decision

### The top of the repository

| Folder      | What it holds                                  |
| ----------- | ---------------------------------------------- |
| `packages/` | The platform, in groups                        |
| `plugins/`  | Our plugins, one folder and one package each   |
| `apps/`     | The Studio, the game page and the playground   |
| `games/`    | The example games, in a workspace of their own |

### Names follow folders

A platform package in `packages/<group>/<name>` is published as `@boardgame-studio/<group>-<name>`. The name says where the package lives and what it is for, also for a repository that installs it from npm.

The one exception is `@boardgame-studio/sdk`. It is the first package that a game developer installs, so it gets the shortest name.

| Folder                       | Package             | Was                     |
| ---------------------------- | ------------------- | ----------------------- |
| `packages/sdk`               | `sdk`               | `game-sdk`              |
| `packages/core/engine`       | `core-engine`       | `state-engine`          |
| `packages/core/testkit`      | `core-testkit`      | `testkit`               |
| `packages/runtime/headless`  | `runtime-headless`  | `runtime-headless`      |
| `packages/runtime/local`     | `runtime-local`     | `runtime-local`         |
| `packages/renderer/protocol` | `renderer-protocol` | `renderer-protocol`     |
| `packages/renderer/testkit`  | `renderer-testkit`  | `renderer-testkit`      |
| `packages/renderer/kit-dom`  | `renderer-kit-dom`  | `dom-kit`               |
| `packages/scene/contract`    | `scene-contract`    | `presentation-contract` |
| `packages/scene/sdk`         | `scene-sdk`         | `presentation-sdk`      |
| `packages/scene/pixi`        | `scene-pixi`        | `renderer-pixi`         |
| `packages/scene/renderer`    | `scene-renderer`    | `scene-renderer`        |
| `packages/studio/cli`        | `studio-cli`        | `cli`                   |
| `packages/studio/protocol`   | `studio-protocol`   | `studio-protocol`       |

All names are in the scope `@boardgame-studio`. The command stays `bgs`. Nothing is published yet, so the old names are not kept.

Later packages follow the same rule, for example `renderer-kit-pixi` and `runtime-server`.

### The tools find a package by its name

The source alias, the boundaries, the test projects and the scripts read the list of packages from the workspace. They do not know folders, so a package can move without changing them.

### A plugin is one package with levels

> [ADR 10](0010-no-scene-toolkit.md) removes the `scene` level and `client/scene` of the games, and says what goes into the `dom` and `pixi` levels.

Each plugin is one npm package, so that anybody can publish one under any name. It is recognized by its `plugin.json`, as in [ADR 7](0007-plugins.md).

A plugin has levels, and each level is a subpath export:

| Level                          | What it holds                                       |
| ------------------------------ | --------------------------------------------------- |
| `/core`                        | The mechanics: types, helpers for rules, and agents |
| `/scene`, `/dom`, `/pixi`, ... | The parts for pictures, one for each technology     |

`plugin.json` lists the levels. The libraries of a picture level, such as `pixi.js`, are optional peer dependencies, so a game that uses only `/core` does not install them.

The core of a game may import only the `/core` level of a plugin. A renderer may also import the level of its own technology. The boundaries check this by subpath, for our plugins and for others alike.

Our plugins are named `@boardgame-studio/plugin-<name>`.

Kits for a technology, such as `renderer-kit-dom` or the scene toolkit, are not plugins. They know nothing about games, and they belong to the platform.

### The layout of a game

> Amended on 2026-12-19 (MAL-271): the half of a game that shows it is its **client**. Its folder is `client/`, where it was `renderers/` before, and `game.json` lists its renderers in `clients`, where the field was `renderers`. The protocol and the kits keep the word renderer: a client is a renderer of the protocol.

```
games/gem-rivals/
  game.json             the manifest: the core and the clients
  core/                 the package gem-rivals: rules, agents, log texts, tests
  client/
    shared/             gem-rivals-shared: what the browser renderers share
    assets/             the images
    scene/              gem-rivals-scene: the "Table" renderer
    dom/                gem-rivals-dom: the "HTML" renderer
```

- `game.json` lies at the root of the game, so the folder of the game gives its address in the Studio.
- `core/` knows nothing about pictures.
- `client/shared/` holds what several renderers of the game share: names and descriptions, asset IDs, colors, the image generator, and the model of a choice in progress. It has no DOM and no Pixi. A game with one renderer does not need it.
- Each renderer is its own package. It depends on the core only for its types, and may depend on `shared`.
- The template and `bgs create` make the same layout.

### The games have a workspace of their own

`games/` has its own `pnpm-workspace.yaml` and lock file. It installs the platform and the plugins as packed packages, as the template test already does. The monorepo has no alias and no path to the games, and the Studio opens them like any other folder.

> Amended on 2026-12-20 (MAL-251): `games/` keeps no lock file in git. The lock file holds a checksum of each packed package, so it would change with every change of the platform. The games pin the exact versions of their other dependencies in their `package.json` files, and `pnpm test:games` packs the platform, installs the games and checks them.

So the examples use only what an outside developer can use. Moving them to their own repository later changes only where the packages come from.

## Consequences

- Every import of the platform changes once. The work happens before M4, while nothing is published.
- A change of the platform reaches the games only after it is packed again. A script does that, and CI runs the games after it.
- A plugin can be written outside this repository, and checked by the same rules as ours.
- The boundaries gain a rule for the levels of a plugin, and lose the folder names of games.
- [ADR 5](0005-game-projects.md) still holds: a game is a folder. Its layout inside is now the one above.
- [ADR 7](0007-plugins.md) still holds, except for its folders: levels replace the folders `rules` and `presentation` inside a plugin.
