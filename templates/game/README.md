# My game

A game for [Boardgame Studio](https://github.com/maleksandar/boardgame-studio). It starts as Pig, a small dice game, so that you can change something that already works.

## Start

You need Node.js 24 and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm dev
```

`pnpm dev` opens the game in the Studio. Change a file, and the running match continues with the new code.

| Command          | What it does                 |
| ---------------- | ---------------------------- |
| `pnpm dev`       | Opens the game in the Studio |
| `pnpm test`      | Runs the tests               |
| `pnpm typecheck` | Finds mistakes in the types  |

## Files

The game has two packages. The **core** has the rules, and knows nothing about the screen. The **renderer** shows what one player may know, and decides how they play. It needs only the types of the core, so it could also live in another folder or repository.

| Path                      | Purpose                                                           |
| ------------------------- | ----------------------------------------------------------------- |
| `core/game.json`          | Name, description, the rules, and the list of renderers           |
| `core/src/rules/index.ts` | The rules. The default export is the game definition              |
| `core/assets/`            | Pictures and fonts. `assets/die-1.svg` has the ID `die-1`         |
| `core/test/`              | Tests that play the game without a screen                         |
| `renderer/src/adapter.ts` | The picture. It turns what a player sees into shapes and text     |
| `renderer/src/index.ts`   | The renderer. The scene toolkit turns the adapter into a renderer |
| `renderer/test/`          | Tests that play complete matches through the picture              |

A game can have several renderers. Each one is a package, listed in `renderers` in `core/game.json`, and the first one is the default.

The Studio saves matches in `core/.bgs/`. Git ignores this folder.

## Make it yours

1. Change the description in `core/game.json`.
2. Change the rules and the picture, and keep the tests up to date.
3. After you share the game, increase `version` in the rules when the same moves could end differently.

Rules must be deterministic. Use `context.random` instead of `Math.random()`, and never read the clock.
