# My game

A game for [Boardgame Studio](https://github.com/boardgame-studio/core). It starts as Pig, a small dice game, so that you can change something that already works.

## Start

You need Node.js 24 and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

`pnpm dev` opens the game in the Studio. Change a file, and the running match continues with the new code.

| Command          | What it does                                                                       |
| ---------------- | ---------------------------------------------------------------------------------- |
| `pnpm dev`       | Opens the game in the Studio                                                       |
| `pnpm test`      | Runs the tests                                                                     |
| `pnpm build`     | Builds the bundle of the game in `.bgs/<version>/build`, and plays a match with it |
| `pnpm typecheck` | Finds mistakes in the types                                                        |

## Files

The game has a **core** and a **client**. The core has the rules, and knows nothing about the screen. The client shows what one player may know, and decides how they play. It needs only the types of the core, so another developer could write it on their own.

| Path                      | Purpose                                                          |
| ------------------------- | ---------------------------------------------------------------- |
| `game.json`               | Name, description and tags                                       |
| `core/src/rules/index.ts` | The rules. The default export is the game definition             |
| `core/test/`              | Tests that play the game without a screen                        |
| `client/assets/`          | Pictures and fonts. `client/assets/die-1.svg` has the ID `die-1` |
| `client/dom/src/board.ts` | The HTML client: the die, the scores and the buttons             |
| `client/dom/src/index.ts` | Connects the board to the Studio, through the renderer protocol  |
| `client/dom/test/`        | Tests that run the client in a browser, without the Studio       |

A game can have several clients. Each one is a package in `client/<name>`, and the Studio finds it there. `defaultClient` in `game.json` names the one that a match opens in, and without it that is the HTML client. `bgs create . --client pixi` adds a client that draws with Pixi.

These parts are found in the same way, when you add them:

| Path                        | Purpose                                                       |
| --------------------------- | ------------------------------------------------------------- |
| `core/src/bots/index.ts`    | Computer players                                              |
| `core/src/metrics/index.ts` | What the reports of matches track                             |
| `docs/guides/rules.md`      | The rules for the players. The first heading is the title     |
| `client/assets/cover.png`   | The image of the game in lists. PNG, JPEG or WebP, up to 2 MB |

The Studio keeps builds, matches and results in `.bgs/`, in a folder for each version. Git ignores it.

## Make it yours

1. Change the description in `game.json`.
2. Change the rules and the client, and keep the tests up to date.
3. Increase `version` in `game.json` when you share a new build. It is the version for people, such as `0.2.0`.
4. After you share the game, increase `version` in the rules when the same moves could end differently. It says whether a saved match still fits.

Rules must be deterministic. Use `context.random` instead of `Math.random()`, and never read the clock.
