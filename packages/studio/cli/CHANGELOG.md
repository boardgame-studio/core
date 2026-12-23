# @boardgame-studio/studio-cli

## 0.1.0-next.9

### Patch Changes

- [#94](https://github.com/boardgame-studio/core/pull/94) [`f4e4ace`](https://github.com/boardgame-studio/core/commit/f4e4ace6da52d20adb22579f059bc60ca9631846) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build` writes `.bgs/build-source.json` beside the bundle: the hash of each source file that it used. A host can tell from it whether a build is out of date.
- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.9
  - @boardgame-studio/runtime-headless@0.1.0-next.9
  - @boardgame-studio/runtime-local@0.1.0-next.9
  - @boardgame-studio/sdk@0.1.0-next.9
  - @boardgame-studio/studio-project@0.1.0-next.9
  - @boardgame-studio/studio-protocol@0.1.0-next.9

## 0.1.0-next.8

### Patch Changes

- [#89](https://github.com/boardgame-studio/core/pull/89) [`e15b6af`](https://github.com/boardgame-studio/core/commit/e15b6af64b1ae763ea0297060453d1dddd772c63) Thanks [@maleksandar](https://github.com/maleksandar)! - A computer player is now a **bot** everywhere, because "agent" means an AI model to most people. To move a game:

  - In `game.json`, set `"manifestVersion"` to 3 and rename `"agents"` to `"bots"`. Versions 1 and 2 still open, with a notice.
  - Make the default export of that module a list from the new `defineBots`, with an `id`, a `name` and an optional `description` for each bot. A module without the list still offers its exports.
  - Rename `PlayerAgent` to `Bot`, `AnyAgent` to `AnyBot`, `randomAgent` to `randomBot`, `isAgent` to `isBot`, `createSearchAgent` to `createSearchBot`, and `findAgents` to `findBots`, which now gives entries with the bot in `bot`.
  - Hosts rename the options `agents`, `agentDelay` and `agentTimeLimit` to `bots`, `botDelay` and `botTimeLimit`.

  Bundles have version 2 with `bots`, and hosts still run version 1. The sandbox contract has version 2 with `bots`, `botMoves` and `maxBotMoves`, and a provider has a new `describe`, which gives the bots and the options of a game to a host that never runs the game's code. `createOptionForm` is now in `studio-protocol`. Saved matches and settings from before are still read.

- Updated dependencies [[`e15b6af`](https://github.com/boardgame-studio/core/commit/e15b6af64b1ae763ea0297060453d1dddd772c63)]:
  - @boardgame-studio/sdk@0.1.0-next.8
  - @boardgame-studio/runtime-headless@0.1.0-next.8
  - @boardgame-studio/runtime-local@0.1.0-next.8
  - @boardgame-studio/studio-protocol@0.1.0-next.8
  - @boardgame-studio/studio-project@0.1.0-next.8
  - @boardgame-studio/renderer-protocol@0.1.0-next.8

## 0.1.0-next.7

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.7
  - @boardgame-studio/runtime-headless@0.1.0-next.7
  - @boardgame-studio/runtime-local@0.1.0-next.7
  - @boardgame-studio/sdk@0.1.0-next.7
  - @boardgame-studio/studio-project@0.1.0-next.7
  - @boardgame-studio/studio-protocol@0.1.0-next.7

## 0.1.0-next.6

### Patch Changes

- [#83](https://github.com/boardgame-studio/core/pull/83) [`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6) Thanks [@maleksandar](https://github.com/maleksandar)! - The bundle manifest may list `agentNames`, the export names of the agents in `agents.js`, and `bgs build` writes them, so that a host can offer the computer players without running the game's code. Bundles without the field still load. A host must read this version before it receives such bundles, because older readers refuse unknown fields.
- Updated dependencies [[`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6)]:
  - @boardgame-studio/sdk@0.1.0-next.6
  - @boardgame-studio/renderer-protocol@0.1.0-next.6
  - @boardgame-studio/runtime-headless@0.1.0-next.6
  - @boardgame-studio/runtime-local@0.1.0-next.6
  - @boardgame-studio/studio-project@0.1.0-next.6
  - @boardgame-studio/studio-protocol@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.5
  - @boardgame-studio/runtime-headless@0.1.0-next.5
  - @boardgame-studio/runtime-local@0.1.0-next.5
  - @boardgame-studio/sdk@0.1.0-next.5
  - @boardgame-studio/studio-project@0.1.0-next.5
  - @boardgame-studio/studio-protocol@0.1.0-next.5

## 0.1.0-next.4

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.4
  - @boardgame-studio/runtime-headless@0.1.0-next.4
  - @boardgame-studio/runtime-local@0.1.0-next.4
  - @boardgame-studio/sdk@0.1.0-next.4
  - @boardgame-studio/studio-project@0.1.0-next.4
  - @boardgame-studio/studio-protocol@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- [#68](https://github.com/boardgame-studio/core/pull/68) [`28dfe09`](https://github.com/boardgame-studio/core/commit/28dfe09fbe3b7fd630b9b3474491db87d937fbce) Thanks [@maleksandar](https://github.com/maleksandar)! - A game that links the core's packages from a local checkout gets one copy of each peer dependency, such as `pixi.js`, in its builds and in the Studio.
- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.3
  - @boardgame-studio/runtime-headless@0.1.0-next.3
  - @boardgame-studio/runtime-local@0.1.0-next.3
  - @boardgame-studio/sdk@0.1.0-next.3
  - @boardgame-studio/studio-project@0.1.0-next.3
  - @boardgame-studio/studio-protocol@0.1.0-next.3

## 0.1.0-next.2

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.2
  - @boardgame-studio/runtime-headless@0.1.0-next.2
  - @boardgame-studio/runtime-local@0.1.0-next.2
  - @boardgame-studio/sdk@0.1.0-next.2
  - @boardgame-studio/studio-project@0.1.0-next.2
  - @boardgame-studio/studio-protocol@0.1.0-next.2

## 0.1.0-next.1

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/renderer-protocol@0.1.0-next.1
  - @boardgame-studio/runtime-headless@0.1.0-next.1
  - @boardgame-studio/runtime-local@0.1.0-next.1
  - @boardgame-studio/sdk@0.1.0-next.1
  - @boardgame-studio/studio-project@0.1.0-next.1
  - @boardgame-studio/studio-protocol@0.1.0-next.1

## 0.1.0-next.0

### Patch Changes

- Updated dependencies [[`5a2e817`](https://github.com/boardgame-studio/core/commit/5a2e817423d08c6bd3deff4252b099639a9e577c)]:
  - @boardgame-studio/sdk@0.1.0-next.0
  - @boardgame-studio/renderer-protocol@0.1.0-next.0
  - @boardgame-studio/runtime-headless@0.1.0-next.0
  - @boardgame-studio/runtime-local@0.1.0-next.0
  - @boardgame-studio/studio-project@0.1.0-next.0
  - @boardgame-studio/studio-protocol@0.1.0-next.0
