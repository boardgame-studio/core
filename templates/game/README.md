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

| Path                        | Purpose                                                       |
| --------------------------- | ------------------------------------------------------------- |
| `game.json`                 | Name, description, and the paths to the game's parts          |
| `src/rules/index.ts`        | The rules. The default export is the game definition          |
| `src/presentation/index.ts` | The picture. It turns what a player sees into shapes and text |
| `assets/`                   | Pictures and fonts. `assets/die-1.svg` has the ID `die-1`     |
| `test/`                     | Tests that play the game without a screen                     |

The Studio saves matches in `.bgs/`. Git ignores this folder.

## Make it yours

1. Change the description in `game.json`.
2. Change the rules and the picture, and keep the tests up to date.
3. After you share the game, increase `version` in the rules when the same moves could end differently.

Rules must be deterministic. Use `context.random` instead of `Math.random()`, and never read the clock.
