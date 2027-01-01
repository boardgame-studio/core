# @boardgame-studio/core-engine

## 0.1.0-next.59

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.59

## 0.1.0-next.58

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.58

## 0.1.0-next.57

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.57

## 0.1.0-next.56

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.56

## 0.1.0-next.55

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.55

## 0.1.0-next.54

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.54

## 0.1.0-next.53

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.53

## 0.1.0-next.52

### Minor Changes

- [#267](https://github.com/boardgame-studio/core/pull/267) [`4fab10f`](https://github.com/boardgame-studio/core/commit/4fab10fe000aee13d24ab96f2f8b7b6d52cab5c1) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can let players take back their own last command with `canTakeBack`, and a replay shows only the moves that count.

### Patch Changes

- Updated dependencies [[`4fab10f`](https://github.com/boardgame-studio/core/commit/4fab10fe000aee13d24ab96f2f8b7b6d52cab5c1)]:
  - @boardgame-studio/sdk@0.1.0-next.52

## 0.1.0-next.51

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.51

## 0.1.0-next.50

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.50

## 0.1.0-next.49

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.49

## 0.1.0-next.48

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.48

## 0.1.0-next.47

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.47

## 0.1.0-next.46

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.46

## 0.1.0-next.45

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.45

## 0.1.0-next.44

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.44

## 0.1.0-next.43

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.43

## 0.1.0-next.42

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.42

## 0.1.0-next.41

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.41

## 0.1.0-next.40

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.40

## 0.1.0-next.39

### Minor Changes

- [#219](https://github.com/boardgame-studio/core/pull/219) [`8c4eb9b`](https://github.com/boardgame-studio/core/commit/8c4eb9b2286065957ef1ff120a8c29aeb2f14441) Thanks [@maleksandar](https://github.com/maleksandar)! - The tab Analysis of a replay shows the numbers of the match at each move: turns, moves and choices, and all metrics of the game, with lines through the match.

  - `analyzeSteps` of the engine measures a replay at each revision. `analyzeInSandbox` and `checkAnalysis` of `runtime-batch` do it in a sandbox.
  - `MatchTools` takes `analysis`, `analytics` and the control `analyze`. Without the control, there is no tab.
  - The tools beside a match start as icons. `startsOpen` opens them at once, and `shown` says which match is on the screen.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.39

## 0.1.0-next.38

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.38

## 0.1.0-next.37

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.37

## 0.1.0-next.36

### Patch Changes

- Updated dependencies [[`d204abf`](https://github.com/boardgame-studio/core/commit/d204abf3151e984fd6d936d8fe424854d66eacc9)]:
  - @boardgame-studio/sdk@0.1.0-next.36

## 0.1.0-next.35

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.35

## 0.1.0-next.34

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.34

## 0.1.0-next.33

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.33

## 0.1.0-next.32

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.32

## 0.1.0-next.31

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.31

## 0.1.0-next.30

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.30

## 0.1.0-next.29

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.29

## 0.1.0-next.28

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.28

## 0.1.0-next.27

### Patch Changes

- [#171](https://github.com/boardgame-studio/core/pull/171) [`cd22b5e`](https://github.com/boardgame-studio/core/commit/cd22b5e7ab5b1128f15f7e8e03559af79071709b) Thanks [@maleksandar](https://github.com/maleksandar)! - `studio-pages/tools` has the tools beside a match as one component (`MatchTools`), with a style for a page that has a look of its own (`tools.css`), and the end screen (`EndScreen`). `reportOf` makes what they show from a recording.

  `recordInSandbox` also gives the saved match, who saw each event and the log in the words of the game. With `last` it gives the end of a match that goes on, and what each player can do. `MoveLog` and `SightFinder` are in `core-engine` now.

  `connectMatch` can `reconnect` for another seat. A replay has buttons to the start and to the end.

  The filter on the page Replays stays after a replay.

- Updated dependencies [[`00fc389`](https://github.com/boardgame-studio/core/commit/00fc3891b24d3cc51e2b6451e1dc3ca0ed953318), [`2021e1d`](https://github.com/boardgame-studio/core/commit/2021e1db8551698aba22ff4044eac7fec7f4bb9f)]:
  - @boardgame-studio/sdk@0.1.0-next.27

## 0.1.0-next.26

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.26

## 0.1.0-next.25

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.25

## 0.1.0-next.24

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.24

## 0.1.0-next.23

### Patch Changes

- [#148](https://github.com/boardgame-studio/core/pull/148) [`50f5a28`](https://github.com/boardgame-studio/core/commit/50f5a287d5eb57a47cf7aa889b5bae19f44ab4d3) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have a tutorial: `core/src/tutorial/index.ts` with the steps from `defineTutorial`. It teaches in a real match, where the player gets one short text and only the moves that fit it. The Studio shows a "Learn to play" button, `bgs build` puts the tutorial into the bundle, and `checkTutorial` of the test kit plays it to find steps that do not work. Clients need no change, and can show the lesson themselves with `showsLessons`.
- Updated dependencies [[`73f329a`](https://github.com/boardgame-studio/core/commit/73f329a18353a8aea5744b41ee53af661ea5e334), [`50f5a28`](https://github.com/boardgame-studio/core/commit/50f5a287d5eb57a47cf7aa889b5bae19f44ab4d3)]:
  - @boardgame-studio/sdk@0.1.0-next.23

## 0.1.0-next.22

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.22

## 0.1.0-next.21

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.21

## 0.1.0-next.20

### Patch Changes

- Updated dependencies [[`124f270`](https://github.com/boardgame-studio/core/commit/124f270b79bcd2eed82d0b59b478875b58bbba78)]:
  - @boardgame-studio/sdk@0.1.0-next.20

## 0.1.0-next.19

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.19

## 0.1.0-next.18

### Patch Changes

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can list the colors of its pieces, `colors` in `game.json`, and each seat chooses one before a match. Clients get them as `colors` in every update, beside the names. `assignColors` gives a free color to who chose none.

- [#127](https://github.com/boardgame-studio/core/pull/127) [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4) Thanks [@maleksandar](https://github.com/maleksandar)! - A game can have spectators: `spectators` of `defineGame` says what someone without a seat sees, and `checkGame` checks that it is only what every player knows. Updates for them have the `playerId` `SPECTATOR_ID`. The sandbox and a recording give them for each revision, a description says whether a game has them, and "Show as" in the Studio shows them.
- Updated dependencies [[`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4), [`b485d8a`](https://github.com/boardgame-studio/core/commit/b485d8a639943ffd6b06affb9c46bc7e5ea1a9e4)]:
  - @boardgame-studio/sdk@0.1.0-next.18

## 0.1.0-next.17

### Patch Changes

- Updated dependencies [[`4a19ee0`](https://github.com/boardgame-studio/core/commit/4a19ee0f5b6fc8986b4528939998671d2dfa7f89)]:
  - @boardgame-studio/sdk@0.1.0-next.17

## 0.1.0-next.16

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.16

## 0.1.0-next.15

### Patch Changes

- Updated dependencies [[`8e91b21`](https://github.com/boardgame-studio/core/commit/8e91b211d5344f76d3df13c13edfbb9df5828f61)]:
  - @boardgame-studio/sdk@0.1.0-next.15

## 0.1.0-next.14

### Patch Changes

- Updated dependencies [[`8edc49d`](https://github.com/boardgame-studio/core/commit/8edc49df8ac570f0936fcf632e066619b5441bee)]:
  - @boardgame-studio/sdk@0.1.0-next.14

## 0.1.0-next.13

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.13

## 0.1.0-next.12

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.12

## 0.1.0-next.11

### Patch Changes

- Updated dependencies [[`7be6454`](https://github.com/boardgame-studio/core/commit/7be6454db478cdce899066bc4d82bd60ca593af0)]:
  - @boardgame-studio/sdk@0.1.0-next.11

## 0.1.0-next.10

### Patch Changes

- [#100](https://github.com/boardgame-studio/core/pull/100) [`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf) Thanks [@maleksandar](https://github.com/maleksandar)! - Every match can get a report: how it ended, winners, scores, turns, actions, choices, and how long people thought. `createMatchReport` makes it from a saved match, so real and simulated matches give the same one. A game lists what else to track with `defineMetrics`, in the module that `metrics` in `game.json` names. A batch of matches becomes a simulation report, which can be shown as one HTML page with charts.
- Updated dependencies [[`c059f3e`](https://github.com/boardgame-studio/core/commit/c059f3e872a0f18442d96ee0dc0c6f6a5a8b89bf)]:
  - @boardgame-studio/sdk@0.1.0-next.10

## 0.1.0-next.9

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.9

## 0.1.0-next.8

### Patch Changes

- Updated dependencies [[`e15b6af`](https://github.com/boardgame-studio/core/commit/e15b6af64b1ae763ea0297060453d1dddd772c63)]:
  - @boardgame-studio/sdk@0.1.0-next.8

## 0.1.0-next.7

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.7

## 0.1.0-next.6

### Patch Changes

- Updated dependencies [[`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6)]:
  - @boardgame-studio/sdk@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.5

## 0.1.0-next.4

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.3

## 0.1.0-next.2

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.2

## 0.1.0-next.1

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/sdk@0.1.0-next.1

## 0.1.0-next.0

### Patch Changes

- Updated dependencies [[`5a2e817`](https://github.com/boardgame-studio/core/commit/5a2e817423d08c6bd3deff4252b099639a9e577c)]:
  - @boardgame-studio/sdk@0.1.0-next.0
