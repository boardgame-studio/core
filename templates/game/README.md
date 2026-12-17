# My game

A game for [Boardgame Studio](https://github.com/maleksandar/boardgame-studio). It starts as Pig, a small dice game, so that you can change something that already works.

## Start

You need Node.js 24 and [pnpm](https://pnpm.io).

```sh
pnpm install
pnpm test
pnpm typecheck
```

The platform packages are not on npm yet. Until then, this template works only with packages that you pack from the platform repository.

## Files

| Path                 | Purpose                                              |
| -------------------- | ---------------------------------------------------- |
| `game.json`          | Name, description, and the paths to the game's parts |
| `src/rules/index.ts` | The rules. The default export is the game definition |
| `test/`              | Tests that play the game without a screen            |

## Make it yours

1. Change the name in `game.json` and `package.json`, and the `id` in `src/rules/index.ts`.
2. Change the rules, and keep the tests up to date.
3. After you share the game, increase `version` in the rules when the same moves could end differently.

Rules must be deterministic. Use `context.random` instead of `Math.random()`, and never read the clock.
