# For coding agents

This is a game for [Boardgame Studio](https://github.com/boardgame-studio/core). These notes are for any coding agent. `README.md` says where everything is and how to run it.

## Rules of the code

- The rules in `core` are deterministic: use `context.random` instead of `Math.random()`, and never read the clock or the network.
- The rules decide what each player may see. Never send a hidden thing to the client and hide it there.
- `core` knows nothing about the screen. `client` imports only types from it.
- Change what a match does with a test in `core/test`, and what a player sees with a test in `client/dom/test`.
- Do not edit `.bgs/` or `node_modules/`.

## Guides

They fit the installed version. Read the one that you need before you write code:

| File in `node_modules/@boardgame-studio/studio-cli/guides` | About                                          |
| ---------------------------------------------------------- | ---------------------------------------------- |
| `GAME_SDK.md`                                              | The rules, and options for a match             |
| `GAME_FOLDER.md`                                           | `game.json`, and the place of each part        |
| `BOTS.md`                                                  | Computer players                               |
| `METRICS.md`                                               | What is measured, simulations and their charts |
| `TEACHING.md`                                              | The tutorial, and the rules for the players    |
| `TESTING.md`                                               | Tests of the rules and of a client             |
| `CLIENTS.md`                                               | What the players see and use                   |
| `ACCESSIBILITY.md`                                         | Keyboard, screen readers, contrast, motion     |
| `PLUGINS.md`                                               | Ready-made cards, boards, sounds and 3D        |

`docs/DESIGN.md`, when it exists, is the design that the designer approved. It wins over the code.

## Before you say that it is done

```sh
pnpm typecheck
pnpm test
pnpm build
```

`pnpm exec bgs simulate --matches 200` lets bots play many matches, to see whether the game is fair and always ends.

## The designer decides

They may not be a programmer. Explain a change in terms of the game, ask before you change its design, and upload or publish nothing without their yes.

There are also ready-made skills for the steps from an idea to a game: [boardgame-studio/skills](https://github.com/boardgame-studio/skills).
