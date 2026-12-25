# @boardgame-studio/runtime-batch

## 0.1.0-next.26

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.26
  - @boardgame-studio/runtime-headless@0.1.0-next.26
  - @boardgame-studio/runtime-sandbox@0.1.0-next.26
  - @boardgame-studio/sdk@0.1.0-next.26

## 0.1.0-next.25

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.25
  - @boardgame-studio/runtime-headless@0.1.0-next.25
  - @boardgame-studio/runtime-sandbox@0.1.0-next.25
  - @boardgame-studio/sdk@0.1.0-next.25

## 0.1.0-next.24

### Patch Changes

- Updated dependencies [[`153a041`](https://github.com/boardgame-studio/core/commit/153a0415d35c76ee404511d9c07e9a9572f1d159)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.24
  - @boardgame-studio/core-engine@0.1.0-next.24
  - @boardgame-studio/runtime-headless@0.1.0-next.24
  - @boardgame-studio/sdk@0.1.0-next.24

## 0.1.0-next.23

### Patch Changes

- Updated dependencies [[`73f329a`](https://github.com/boardgame-studio/core/commit/73f329a18353a8aea5744b41ee53af661ea5e334), [`50f5a28`](https://github.com/boardgame-studio/core/commit/50f5a287d5eb57a47cf7aa889b5bae19f44ab4d3)]:
  - @boardgame-studio/sdk@0.1.0-next.23
  - @boardgame-studio/core-engine@0.1.0-next.23
  - @boardgame-studio/runtime-headless@0.1.0-next.23
  - @boardgame-studio/runtime-sandbox@0.1.0-next.23

## 0.1.0-next.22

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.22
  - @boardgame-studio/runtime-headless@0.1.0-next.22
  - @boardgame-studio/runtime-sandbox@0.1.0-next.22
  - @boardgame-studio/sdk@0.1.0-next.22

## 0.1.0-next.21

### Patch Changes

- [#139](https://github.com/boardgame-studio/core/pull/139) [`6ea3f08`](https://github.com/boardgame-studio/core/commit/6ea3f08a5138d2a237437ab14fc76747c8389734) Thanks [@maleksandar](https://github.com/maleksandar)! - Removes exports that nothing used. The documents of the project moved: the decisions are in `docs/decisions`, one document for each topic.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.21
  - @boardgame-studio/runtime-headless@0.1.0-next.21
  - @boardgame-studio/runtime-sandbox@0.1.0-next.21
  - @boardgame-studio/sdk@0.1.0-next.21

## 0.1.0-next.20

### Patch Changes

- [#135](https://github.com/boardgame-studio/core/pull/135) [`124f270`](https://github.com/boardgame-studio/core/commit/124f270b79bcd2eed82d0b59b478875b58bbba78) Thanks [@maleksandar](https://github.com/maleksandar)! - Every game that lists its actions offers the bot `Random` in a sandbox too, in the description of a bundle and in a match, unless it has a random bot of its own. `offerBots` and `RANDOM_BOT` share the rule between hosts.
- Updated dependencies [[`124f270`](https://github.com/boardgame-studio/core/commit/124f270b79bcd2eed82d0b59b478875b58bbba78)]:
  - @boardgame-studio/sdk@0.1.0-next.20
  - @boardgame-studio/runtime-sandbox@0.1.0-next.20
  - @boardgame-studio/core-engine@0.1.0-next.20
  - @boardgame-studio/runtime-headless@0.1.0-next.20

## 0.1.0-next.19

### Patch Changes

- [#132](https://github.com/boardgame-studio/core/pull/132) [`edc58b5`](https://github.com/boardgame-studio/core/commit/edc58b5c37f407a41b24a0e2ada775795732526d) Thanks [@maleksandar](https://github.com/maleksandar)! - A batch can keep the moves of each match (`moveBytes` of `runBatch` and `playInSandbox`), and `recordInSandbox` records a match of an experiment from them without running its bots.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.19
  - @boardgame-studio/runtime-headless@0.1.0-next.19
  - @boardgame-studio/runtime-sandbox@0.1.0-next.19
  - @boardgame-studio/sdk@0.1.0-next.19

## 0.1.0-next.18

### Patch Changes

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - `recordInSandbox` records a whole match, of an experiment or saved, with what each player saw at every revision, so that a page can show it again without the rules. `checkRecording` checks it on the trusted side.

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have spectators: `spectators` of `defineGame` says what someone without a seat sees, and `checkGame` checks that it is only what every player knows. Updates for them have the `playerId` `SPECTATOR_ID`. The sandbox and a recording give them for each revision, a description says whether a game has them, and "Show as" in the Studio shows them.
- Updated dependencies [[`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4), [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4), [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4)]:
  - @boardgame-studio/sdk@0.1.0-next.18
  - @boardgame-studio/core-engine@0.1.0-next.18
  - @boardgame-studio/runtime-sandbox@0.1.0-next.18
  - @boardgame-studio/runtime-headless@0.1.0-next.18

## 0.1.0-next.17

### Patch Changes

- Updated dependencies [[`4a19ee0`](https://github.com/boardgame-studio/core/commit/4a19ee0f5b6fc8986b4528939998671d2dfa7f89)]:
  - @boardgame-studio/sdk@0.1.0-next.17
  - @boardgame-studio/core-engine@0.1.0-next.17
  - @boardgame-studio/runtime-headless@0.1.0-next.17
  - @boardgame-studio/runtime-sandbox@0.1.0-next.17

## 0.1.0-next.16

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.16
  - @boardgame-studio/runtime-headless@0.1.0-next.16
  - @boardgame-studio/runtime-sandbox@0.1.0-next.16
  - @boardgame-studio/sdk@0.1.0-next.16

## 0.1.0-next.15

### Patch Changes

- Updated dependencies [[`8e91b21`](https://github.com/boardgame-studio/core/commit/8e91b211d5344f76d3df13c13edfbb9df5828f61)]:
  - @boardgame-studio/sdk@0.1.0-next.15
  - @boardgame-studio/core-engine@0.1.0-next.15
  - @boardgame-studio/runtime-headless@0.1.0-next.15
  - @boardgame-studio/runtime-sandbox@0.1.0-next.15

## 0.1.0-next.14

### Patch Changes

- Updated dependencies [[`8edc49d`](https://github.com/boardgame-studio/core/commit/8edc49df8ac570f0936fcf632e066619b5441bee)]:
  - @boardgame-studio/sdk@0.1.0-next.14
  - @boardgame-studio/core-engine@0.1.0-next.14
  - @boardgame-studio/runtime-headless@0.1.0-next.14
  - @boardgame-studio/runtime-sandbox@0.1.0-next.14

## 0.1.0-next.13

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.13
  - @boardgame-studio/runtime-headless@0.1.0-next.13
  - @boardgame-studio/runtime-sandbox@0.1.0-next.13
  - @boardgame-studio/sdk@0.1.0-next.13

## 0.1.0-next.12

### Patch Changes

- [#111](https://github.com/boardgame-studio/core/pull/111) [`5334609`](https://github.com/boardgame-studio/core/commit/5334609ca852d6fb5eed4ffe7769f0c19224b170) Thanks [@maleksandar](https://github.com/maleksandar)! - A sandbox can play whole matches of an experiment in one call: `playInSandbox`, checked with `checkMatches`. A host records a match that it had to stop with `stoppedMatch`.
- Updated dependencies [[`5334609`](https://github.com/boardgame-studio/core/commit/5334609ca852d6fb5eed4ffe7769f0c19224b170)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.12
  - @boardgame-studio/core-engine@0.1.0-next.12
  - @boardgame-studio/runtime-headless@0.1.0-next.12
  - @boardgame-studio/sdk@0.1.0-next.12

## 0.1.0-next.11

### Patch Changes

- [#108](https://github.com/boardgame-studio/core/pull/108) [`7be6454`](https://github.com/boardgame-studio/core/commit/7be6454db478cdce899066bc4d82bd60ca593af0) Thanks [@maleksandar](https://github.com/maleksandar)! - A sandbox makes the report of a match: `report` of a `GameExecutionProvider`, checked with `checkReport`. A bundle source can have `metrics`, and the description of a game lists them. A provider answers every call with `runInSandbox`.
- Updated dependencies [[`7be6454`](https://github.com/boardgame-studio/core/commit/7be6454db478cdce899066bc4d82bd60ca593af0)]:
  - @boardgame-studio/sdk@0.1.0-next.11
  - @boardgame-studio/core-engine@0.1.0-next.11
  - @boardgame-studio/runtime-headless@0.1.0-next.11

## 0.1.0-next.10

### Patch Changes

- [#98](https://github.com/boardgame-studio/core/pull/98) [`2c371e5`](https://github.com/boardgame-studio/core/commit/2c371e58eef54d20904043ce883980f7bd5b8315) Thanks [@maleksandar](https://github.com/maleksandar)! - Simulations can run in several workers. A match that hangs, stalls, crashes or needs too much memory is stopped and recorded with its seed, and the others go on. A run reports its progress and can be cancelled. `runBatch` has `onTurn`, which says how far a match is.

- [#96](https://github.com/boardgame-studio/core/pull/96) [`b46b5f0`](https://github.com/boardgame-studio/core/commit/b46b5f096ee0ae7668e78875c38dfc0137655cf7) Thanks [@maleksandar](https://github.com/maleksandar)! - The new package `runtime-batch` plays many matches of one experiment with bots. The experiment says the bots for the seats, whether they rotate, the options, the number of matches and the seed. A match that breaks is recorded and the run goes on, and `replayBatchMatch` gives any match as a replay. `playMatch` has `onStart`, which hands over the session before the first move.

- [#106](https://github.com/boardgame-studio/core/pull/106) [`e66fb68`](https://github.com/boardgame-studio/core/commit/e66fb68a778d37b4c0dcadb0b7acf25556d3906b) Thanks [@maleksandar](https://github.com/maleksandar)! - `bgs simulate` builds a game, lets its bots play many matches, and writes a report with charts. It can run the experiment of a report again. An optional `analytics.json` in the game folder chooses which numbers a report shows, in what order and with which charts. `combineReports`, `createView` and `drawChart` do the same for the reports of real matches.

- [#100](https://github.com/boardgame-studio/core/pull/100) [`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf) Thanks [@maleksandar](https://github.com/maleksandar)! - Every match can get a report: how it ended, winners, scores, turns, actions, choices, and how long people thought. `createMatchReport` makes it from a saved match, so real and simulated matches give the same one. A game lists what else to track with `defineMetrics`, in the module that `metrics` in `game.json` names. A batch of matches becomes a simulation report, which can be shown as one HTML page with charts.
- Updated dependencies [[`b46b5f0`](https://github.com/boardgame-studio/core/commit/b46b5f096ee0ae7668e78875c38dfc0137655cf7), [`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf)]:
  - @boardgame-studio/runtime-headless@0.1.0-next.10
  - @boardgame-studio/sdk@0.1.0-next.10
  - @boardgame-studio/core-engine@0.1.0-next.10
