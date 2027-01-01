# Packages

Every package of the platform has the scope `@boardgame-studio` and a name of the form `<group>-<name>`. The group is also its folder: `packages/renderer/kit-dom` is `renderer-kit-dom`.

## For game developers

| Package                 | Folder                           | What it is for                                                                         |
| ----------------------- | -------------------------------- | -------------------------------------------------------------------------------------- |
| `sdk`                   | `packages/sdk`                   | Everything the rules of a game need: `defineGame`, schemas, randomness, bots           |
| `core-testkit`          | `packages/core/testkit`          | Tests of rules: test matches, generated matches, privacy, replays, player updates      |
| `renderer-protocol`     | `packages/renderer/protocol`     | The messages between the core and a client, `defineRenderer`, and the hosts            |
| `renderer-kit-dom`      | `packages/renderer/kit-dom`      | Optional parts for clients in HTML: elements, panels, drag and drop, announcements     |
| `renderer-kit-pixi`     | `packages/renderer/kit-pixi`     | Optional parts for clients drawn with Pixi: the stage, a camera, tweens, input         |
| `renderer-kit-terminal` | `packages/renderer/kit-terminal` | Optional parts for clients in a terminal: numbered answers, questions, tables          |
| `renderer-testkit`      | `packages/renderer/testkit`      | Tests of clients without the rules: send updates, read commands and output             |
| `studio-cli`            | `packages/studio/cli`            | The `bgs` command: `create`, `dev`, `studio`, `play`, `build`, `simulate` and `upload` |

## Inside the platform

| Package                | Folder                          | What it is for                                                                                                                                                                                                                                                                                                             |
| ---------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core-engine`          | `packages/core/engine`          | Runs the rules: sessions, history, undo, time limits, saved matches, replays                                                                                                                                                                                                                                               |
| `core-test-games`      | `packages/core/test-games`      | Tiny games for the tests of the platform. Never published                                                                                                                                                                                                                                                                  |
| `runtime-headless`     | `packages/runtime/headless`     | Plays whole matches without a client, for tests and computer players                                                                                                                                                                                                                                                       |
| `runtime-batch`        | `packages/runtime/batch`        | Plays many matches of one experiment with bots: seats, seeds, failures, metrics and reports, and any match again as a replay. `playInSandbox` plays whole matches inside a sandbox, `recordInSandbox` records one to watch it again, also from its moves alone, and `checkMatches` and `checkRecording` check them outside |
| `runtime-local`        | `packages/runtime/local`        | A match on one device with a client: the game page and `bgs play` use it. Its `MatchLoop` (bots, time limits, the wait for `shown`) knows no screen                                                                                                                                                                        |
| `runtime-sandbox`      | `packages/runtime/sandbox`      | The contract for running a bundle's steps in a sandbox: requests, results, limits, the code that runs inside, `checkStepResult` for the trusted side, and `checkConformance`, which every provider passes ([decisions/bundles.md](decisions/bundles.md))                                                                   |
| `runtime-sandbox-node` | `packages/runtime/sandbox-node` | Runs a bundle's steps in Node.js worker threads, with a deadline and no imports, environment or network, for local and self-hosted servers                                                                                                                                                                                 |
| `runtime-remote`       | `packages/runtime/remote`       | Plays a hosted match in a browser: a renderer session over a WebSocket, with reconnect and the connection status                                                                                                                                                                                                           |
| `studio-protocol`      | `packages/studio/protocol`      | The messages and the API between the Studio, the game page and the CLI, and `checkGame` for the modules of a game                                                                                                                                                                                                          |
| `studio-project`       | `packages/studio/project`       | The model of a game folder: `game.json`, plugins, clients, assets, the library of folders, and the local settings and keys. The CLI reads them only through it                                                                                                                                                             |
| `game-page`            | `apps/game-page`                | The page in which the Studio runs a game. The CLI contains its build                                                                                                                                                                                                                                                       |
| `studio-pages`         | `packages/studio/pages`         | The page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it. Its look comes from the design system, in the repository of the Studio. Not on npm: a release on GitHub has its file                                                                           |
| `studio`               | `apps/studio`                   | The Studio in the browser: the list of games and the settings around `studio-pages`. The CLI contains its build                                                                                                                                                                                                            |

## Plugins

A plugin is one package with a subpath export for each of its levels: `core`, `dom`, `pixi` and `playcanvas`. [PLUGINS.md](PLUGINS.md) explains how to use and write one.

| Package                  | Folder                    | What it is for                                                                      |
| ------------------------ | ------------------------- | ----------------------------------------------------------------------------------- |
| `plugin-playing-cards`   | `plugins/playing-cards`   | A deck of 52 playing cards, with their faces and names                              |
| `plugin-board-graph`     | `plugins/board-graph`     | Boards made of places, links and regions: adjacency, paths, regions                 |
| `plugin-ismcts`          | `plugins/ismcts`          | A strong computer player for any game that lists its actions                        |
| `plugin-playcanvas`      | `plugins/playcanvas`      | Clients in 3D: a stage with light and shadows, a camera, motion, picking and models |
| `plugin-sound`           | `plugins/sound`           | The sound effects and the music of a game, in every kind of client                  |
| `plugin-tabletop-sounds` | `plugins/tabletop-sounds` | Ready sounds for cards, dice, chips and pieces                                      |

## Games

The reference games are in a repository of their own, [boardgame-studio/games](https://github.com/boardgame-studio/games), and install the packages above from npm. Each game has a `core` package with the rules, and its clients in `client/`. Their packages have the name of the game, such as `hearts` and `hearts-dom`, without the scope.
