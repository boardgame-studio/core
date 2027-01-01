# @boardgame-studio/sdk

## 0.1.0-next.59

No changes in this release.

## 0.1.0-next.58

No changes in this release.

## 0.1.0-next.57

No changes in this release.

## 0.1.0-next.56

No changes in this release.

## 0.1.0-next.55

No changes in this release.

## 0.1.0-next.54

No changes in this release.

## 0.1.0-next.53

No changes in this release.

## 0.1.0-next.52

### Minor Changes

- [#267](https://github.com/boardgame-studio/core/pull/267) [`4fab10f`](https://github.com/boardgame-studio/core/commit/4fab10fe000aee13d24ab96f2f8b7b6d52cab5c1) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can let players take back their own last command with `canTakeBack`, and a replay shows only the moves that count.

## 0.1.0-next.51

No changes in this release.

## 0.1.0-next.50

No changes in this release.

## 0.1.0-next.49

No changes in this release.

## 0.1.0-next.48

No changes in this release.

## 0.1.0-next.47

No changes in this release.

## 0.1.0-next.46

No changes in this release.

## 0.1.0-next.45

No changes in this release.

## 0.1.0-next.44

No changes in this release.

## 0.1.0-next.43

No changes in this release.

## 0.1.0-next.42

No changes in this release.

## 0.1.0-next.41

No changes in this release.

## 0.1.0-next.40

No changes in this release.

## 0.1.0-next.39

No changes in this release.

## 0.1.0-next.38

No changes in this release.

## 0.1.0-next.37

No changes in this release.

## 0.1.0-next.36

### Minor Changes

- [#204](https://github.com/boardgame-studio/core/pull/204) [`d204abf`](https://github.com/boardgame-studio/core/commit/d204abf3151e984fd6d936d8fe424854d66eacc9) Thanks [@maleksandar](https://github.com/maleksandar)! - A plugin that plays the sound effects and the music of a game in every kind of client. A plugin can have the level `audio`. `bgs build` names assets of more than 5 MB.

## 0.1.0-next.35

No changes in this release.

## 0.1.0-next.34

No changes in this release.

## 0.1.0-next.33

No changes in this release.

## 0.1.0-next.32

No changes in this release.

## 0.1.0-next.31

No changes in this release.

## 0.1.0-next.30

No changes in this release.

## 0.1.0-next.29

No changes in this release.

## 0.1.0-next.28

No changes in this release.

## 0.1.0-next.27

### Patch Changes

- [#160](https://github.com/boardgame-studio/core/pull/160) [`00fc389`](https://github.com/boardgame-studio/core/commit/00fc3891b24d3cc51e2b6451e1dc3ca0ed953318) Thanks [@maleksandar](https://github.com/maleksandar)! - `studio-pages` is the page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it, so a change reaches both. They have the look of the platform's site now, which is dark. The program around the page can add a menu with pages of its own, and a match goes on behind them.

  The form for a new match looks like the page Playtest of the site: play with bots, or against yourself in every seat. **Build** chooses what you play: your files as they are now, or one of your builds.

  Everything that the tools make for a game is in a folder for its version now, such as `.bgs/0.3.0`: the `build`, your `saves`, your `playtests` and the results of `simulations`. The Studio keeps each playtest as it goes on, and **Continue a match** on the page Playtest leads back into it. **Replays** has all matches, finished or not, of all builds or of one. A new build replaces the last one of the same version. Older files in `.bgs/bundle`, `.bgs/saves` and `.bgs/reports` stay, but the tools do not read them anymore.

  The tools beside a match have a border to drag. Past a point, or after a double click, they collapse, which leaves a narrow bar with undo, pause, restart and leave. You can paste the key for uploads in the settings.

- [#163](https://github.com/boardgame-studio/core/pull/163) [`2021e1d`](https://github.com/boardgame-studio/core/commit/2021e1db8551698aba22ff4044eac7fec7f4bb9f) Thanks [@maleksandar](https://github.com/maleksandar)! - The bar above a playtest shows the players, as on the platform's site: whose turn it is, who waits, and who is a bot or won.

  `bgs upload --build 0.3.0` sends a build that you have already. `bgs simulate --progress` says on lines of JSON how many matches are over, in all and in each thread, for a program that runs it. `studio-pages` gives the program around it the game with its bots, the builds, the results of simulations and the parts of its menu.

## 0.1.0-next.26

No changes in this release.

## 0.1.0-next.25

No changes in this release.

## 0.1.0-next.24

No changes in this release.

## 0.1.0-next.23

### Patch Changes

- [#146](https://github.com/boardgame-studio/core/pull/146) [`73f329a`](https://github.com/boardgame-studio/core/commit/73f329a18353a8aea5744b41ee53af661ea5e334) Thanks [@maleksandar](https://github.com/maleksandar)! - A new plugin for clients in 3D, `@boardgame-studio/plugin-playcanvas`: a stage with light, shadows and an overlay, a camera, motion, picking, meshes with colors and wind, water, models and an access layer. The manifest of a plugin knows the level `playcanvas`.

- [#148](https://github.com/boardgame-studio/core/pull/148) [`50f5a28`](https://github.com/boardgame-studio/core/commit/50f5a287d5eb57a47cf7aa889b5bae19f44ab4d3) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have a tutorial: `core/src/tutorial/index.ts` with the steps from `defineTutorial`. It teaches in a real match, where the player gets one short text and only the moves that fit it. The Studio shows a "Learn to play" button, `bgs build` puts the tutorial into the bundle, and `checkTutorial` of the test kit plays it to find steps that do not work. Clients need no change, and can show the lesson themselves with `showsLessons`.

## 0.1.0-next.22

No changes in this release.

## 0.1.0-next.21

No changes in this release.

## 0.1.0-next.20

### Patch Changes

- [#135](https://github.com/boardgame-studio/core/pull/135) [`124f270`](https://github.com/boardgame-studio/core/commit/124f270b79bcd2eed82d0b59b478875b58bbba78) Thanks [@maleksandar](https://github.com/maleksandar)! - Every game that lists its actions offers the bot `Random` in a sandbox too, in the description of a bundle and in a match, unless it has a random bot of its own. `offerBots` and `RANDOM_BOT` share the rule between hosts.

## 0.1.0-next.19

No changes in this release.

## 0.1.0-next.18

### Patch Changes

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can list the colors of its pieces, `colors` in `game.json`, and each seat chooses one before a match. Clients get them as `colors` in every update, beside the names. `assignColors` gives a free color to who chose none.

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have spectators: `spectators` of `defineGame` says what someone without a seat sees, and `checkGame` checks that it is only what every player knows. Updates for them have the `playerId` `SPECTATOR_ID`. The sandbox and a recording give them for each revision, a description says whether a game has them, and "Show as" in the Studio shows them.

## 0.1.0-next.17

### Patch Changes

- [#124](https://github.com/boardgame-studio/core/pull/124) [`4a19ee0`](https://github.com/boardgame-studio/core/commit/4a19ee0f5b6fc8986b4528939998671d2dfa7f89) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs build` says when a change needs a major version: other players, another version of the rules, or options with which settings from before do not work. Below 1.0.0 a minor version is enough. `findBreakingChanges`, `mayBreak` and `nextBreakingVersion` of the SDK have the rules, for hosts. A build that fails no longer leaves half a bundle, which stopped the next build.

## 0.1.0-next.16

No changes in this release.

## 0.1.0-next.15

### Patch Changes

- [#118](https://github.com/boardgame-studio/core/pull/118) [`8e91b21`](https://github.com/boardgame-studio/core/commit/8e91b211d5344f76d3df13c13edfbb9df5828f61) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have a version for people in `game.json`, such as `"version": "1.2.0"`. It is in the manifest of the build and in its name.

## 0.1.0-next.14

### Patch Changes

- [#116](https://github.com/boardgame-studio/core/pull/116) [`8edc49d`](https://github.com/boardgame-studio/core/commit/8edc49df8ac570f0936fcf632e066619b5441bee) Thanks [@maleksandar](https://github.com/maleksandar)! - Version 4 of `game.json`: the Studio and `bgs build` find the rules, bots, metrics, clients, assets, cover, background and guides in their standard places, and the file names a path only for a part that is elsewhere. Older versions keep their meaning. Bundles have version 3, with a cover and a background, and their content hash covers the whole manifest.

## 0.1.0-next.13

No changes in this release.

## 0.1.0-next.12

No changes in this release.

## 0.1.0-next.11

### Patch Changes

- [#108](https://github.com/boardgame-studio/core/pull/108) [`7be6454`](https://github.com/boardgame-studio/core/commit/7be6454db478cdce899066bc4d82bd60ca593af0) Thanks [@maleksandar](https://github.com/maleksandar)! - A sandbox makes the report of a match: `report` of a `GameExecutionProvider`, checked with `checkReport`. A bundle source can have `metrics`, and the description of a game lists them. A provider answers every call with `runInSandbox`.

## 0.1.0-next.10

### Patch Changes

- [#100](https://github.com/boardgame-studio/core/pull/100) [`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf) Thanks [@maleksandar](https://github.com/maleksandar)! - Every match can get a report: how it ended, winners, scores, turns, actions, choices, and how long people thought. `createMatchReport` makes it from a saved match, so real and simulated matches give the same one. A game lists what else to track with `defineMetrics`, in the module that `metrics` in `game.json` names. A batch of matches becomes a simulation report, which can be shown as one HTML page with charts.

## 0.1.0-next.9

No changes in this release.

## 0.1.0-next.8

### Patch Changes

- [#89](https://github.com/boardgame-studio/core/pull/89) [`e15b6af`](https://github.com/boardgame-studio/core/commit/e15b6af64b1ae763ea0297060453d1dddd772c63) Thanks [@maleksandar](https://github.com/maleksandar)! - A computer player is now a **bot** everywhere, because "agent" means an AI model to most people. To move a game:

  - In `game.json`, set `"manifestVersion"` to 3 and rename `"agents"` to `"bots"`. Versions 1 and 2 still open, with a notice.
  - Make the default export of that module a list from the new `defineBots`, with an `id`, a `name` and an optional `description` for each bot. A module without the list still offers its exports.
  - Rename `PlayerAgent` to `Bot`, `AnyAgent` to `AnyBot`, `randomAgent` to `randomBot`, `isAgent` to `isBot`, `createSearchAgent` to `createSearchBot`, and `findAgents` to `findBots`, which now gives entries with the bot in `bot`.
  - Hosts rename the options `agents`, `agentDelay` and `agentTimeLimit` to `bots`, `botDelay` and `botTimeLimit`.

  Bundles have version 2 with `bots`, and hosts still run version 1. The sandbox contract has version 2 with `bots`, `botMoves` and `maxBotMoves`, and a provider has a new `describe`, which gives the bots and the options of a game to a host that never runs the game's code. `createOptionForm` is now in `studio-protocol`. Saved matches and settings from before are still read.

## 0.1.0-next.7

No changes in this release.

## 0.1.0-next.6

### Patch Changes

- [#83](https://github.com/boardgame-studio/core/pull/83) [`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6) Thanks [@maleksandar](https://github.com/maleksandar)! - The bundle manifest may list `agentNames`, the export names of the agents in `agents.js`, and `bgs build` writes them, so that a host can offer the computer players without running the game's code. Bundles without the field still load. A host must read this version before it receives such bundles, because older readers refuse unknown fields.

## 0.1.0-next.5

No changes in this release.

## 0.1.0-next.4

No changes in this release.

## 0.1.0-next.3

No changes in this release.

## 0.1.0-next.2

No changes in this release.

## 0.1.0-next.1

No changes in this release.

## 0.1.0-next.0

### Minor Changes

- [`5a2e817`](https://github.com/boardgame-studio/core/commit/5a2e817423d08c6bd3deff4252b099639a9e577c) Thanks [@maleksandar](https://github.com/maleksandar)! - The first published prerelease of the core: the Game SDK, the engine and runtimes, renderer protocol version 2 and its kits, the plugins, the game bundle, and the `bgs` command with the Studio.
