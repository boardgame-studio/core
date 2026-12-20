# My game

A game for [Boardgame Studio](https://github.com/maleksandar/boardgame-studio). It starts as Pig, a small dice game, so that you can change something that already works.

## Start

You need Node.js 24 and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

`pnpm dev` opens the game in the Studio. Change a file, and the running match continues with the new code.

| Command          | What it does                                                              |
| ---------------- | ------------------------------------------------------------------------- |
| `pnpm dev`       | Opens the game in the Studio                                              |
| `pnpm test`      | Runs the tests                                                            |
| `pnpm build`     | Builds the bundle of the game in `.bgs/bundle`, and plays a match with it |
| `pnpm typecheck` | Finds mistakes in the types                                               |

## Files

The game has a **core** and a **client**. The core has the rules, and knows nothing about the screen. The client shows what one player may know, and decides how they play. It needs only the types of the core, so another developer could write it on their own.

| Path                      | Purpose                                                          |
| ------------------------- | ---------------------------------------------------------------- |
| `game.json`               | Name, description, the rules, and the list of clients            |
| `core/src/rules/index.ts` | The rules. The default export is the game definition             |
| `core/test/`              | Tests that play the game without a screen                        |
| `client/assets/`          | Pictures and fonts. `client/assets/die-1.svg` has the ID `die-1` |
| `client/dom/src/board.ts` | The HTML client: the die, the scores and the buttons             |
| `client/dom/src/index.ts` | Connects the board to the Studio, through the renderer protocol  |
| `client/dom/test/`        | Tests that run the client in a browser, without the Studio       |

A game can have several clients. Each one is a package in `client/<name>`, listed in `clients` in `game.json`, and the first one is the default. `bgs create . --client pixi` adds a client that draws with Pixi.

The Studio saves matches in `.bgs/`. Git ignores this folder.

## Make it yours

1. Change the description in `game.json`.
2. Change the rules and the client, and keep the tests up to date.
3. After you share the game, increase `version` in the rules when the same moves could end differently.

Rules must be deterministic. Use `context.random` instead of `Math.random()`, and never read the clock.
