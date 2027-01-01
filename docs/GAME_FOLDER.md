# The folder of a game

Where each part of a game is, and what `game.json` says. The decision behind it is [decisions/projects.md](decisions/projects.md).

## The standard places

The Studio and `bgs build` find each part of a game in its standard place.

| Part       | Place                                             | Notes                                                                                                       |
| ---------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Rules      | `core/src/rules/index.ts`                         | The only part that a game must have                                                                         |
| Bots       | `core/src/bots/index.ts`                          |                                                                                                             |
| Metrics    | `core/src/metrics/index.ts`                       |                                                                                                             |
| Tutorial   | `core/src/tutorial/index.ts`                      | A match that teaches the game, step by step                                                                 |
| Clients    | `client/<name>/src/index.ts`                      | `dom` is shown as HTML, `pixi` as Pixi, `three` as 3D, `terminal` as Terminal, and others by their own name |
| Shared art | `client/shared`                                   | Code that several clients use. It is no client                                                              |
| Assets     | `client/assets/`                                  |                                                                                                             |
| Cover      | `client/assets/cover.png`, `.jpg` or `.webp`      | At most 2 MB                                                                                                |
| Background | `client/assets/background.png`, `.jpg` or `.webp` | At most 2 MB                                                                                                |
| Guides     | `docs/guides/*.md`                                | The first heading is the title. `rules.md` comes first, and the others follow by name                       |
| Charts     | `analytics.json`                                  | How the platform shows the metrics                                                                          |

So a whole `game.json` can be:

```json
{
  "manifestVersion": 4,
  "id": "hearts",
  "name": "Hearts",
  "description": "Avoid the hearts, or take them all.",
  "version": "0.1.0",
  "platform": "^0.1.0",
  "tags": ["cards"]
}
```

`version` is the version of the game for people: three numbers, such as `1.2.0`. It names the build (`hearts@1.2.0+taA5U5MG9qHs`). `bgs build` asks what a build changes and writes the next one here, or you change it yourself. A common way is the last number for a repair, the middle one for something new, and the first one for a game that plays differently. The whole number `version` in the rules is another one: it says whether a saved match still fits.

A part can be somewhere else when `game.json` names its path, in `rules`, `bots`, `metrics`, `tutorial`, `clients`, `assets`, `cover`, `background` or `guides`. A part has one place: the build stops when `game.json` names one and the standard place has another. It also stops when a standard folder has no `index.ts`, a path does not exist, a guide has no heading, or an image has another type or is too large. The message names the file and what to do.

This is version 4 of `game.json`. In versions 1 to 3 the file must name every part, and a part that it leaves out is one that the game does not have. Such games still open. To move one from version 3, set `manifestVersion` to 4 and remove the paths that are the standard ones.

## Colors of the pieces

A game whose players have pieces can let them choose a color. List the colors in `game.json`, at least one for each player:

```json
"colors": [
  { "id": "red", "name": "Red", "value": "#e53935" },
  { "id": "blue", "name": "Blue", "value": "#1e88e5" }
]
```

The form for a new playtest then asks for the color of each seat, under **More settings**. Nobody can have a color that another seat has, and a seat without a choice gets the first one that is free. On the platform each player chooses their own, and the first one to choose a color has it.

A color is only for the eyes. Clients get it with every update, beside the names ([CLIENTS.md](CLIENTS.md)). The rules, the bots, and saved matches do not know it, so a color must not mean anything in the rules, such as who starts.

## Several clients

A game can have several clients: the renderers in its `client` folder, or in packages. The first one is the default, in the order of the table above and then by name. `defaultClient` in `game.json` names another default, such as `"Pixi"`. When a game has several, choose one under **Renderer** in the form for a new playtest, or in the tools during a match. The match continues from where it is with the other renderer, and the Studio remembers the choice for the game. The tabs of the tools talk to the core, so they work the same with every renderer.

To use a package, or to choose the names and the order, list the clients in `game.json`. Then only those are built, and `bgs build` mentions a folder in `client` that the list leaves out.

```json
"clients": [
  { "name": "Text", "kind": "browser", "package": "pig-text" },
  { "name": "Classic", "kind": "browser", "module": "client/classic/src/index.ts" }
]
```

- `package` is an npm package, and a dependency of the game, as a plugin is. It can live in another folder or repository, for example with `pnpm add ../pig-text`.
- `module` is a file of the game folder. It can be in a package of its own inside the game, as the clients in the standard places are: the Studio finds the dependencies of each file from its nearest `package.json`, and the SDK and the plugins from the package of the rules.
- `kind` is `browser` or `terminal`. The Studio runs `browser` renderers, and `bgs play` runs `terminal` ones.

The default export is a renderer from `defineRenderer`. [CLIENTS.md](CLIENTS.md) explains how to write one. A game without clients shows a list of its commands. [decisions/clients.md](decisions/clients.md) explains the boundary between the core and a renderer.

## Everything in one folder for each version

What the tools make for a game is in `.bgs` in its folder, sorted by the `version` in `game.json`. A game without a version uses `0.0.0`. Git ignores `.bgs`.

| Folder                   | What is in it                                                            |
| ------------------------ | ------------------------------------------------------------------------ |
| `.bgs/0.3.0/build`       | The last build of the version                                            |
| `.bgs/0.3.0/playtests`   | Each playtest, as it was left or as it ended                             |
| `.bgs/0.3.0/saves`       | The matches that you saved under a name                                  |
| `.bgs/0.3.0/simulations` | The reports of `bgs simulate`, and their pages when it ran with `--page` |
| `.bgs/cache`             | What the server of the game prepared, for a faster start                 |

The lists of the Studio show the files of all versions. Delete the folder of a version when you no longer need it.
