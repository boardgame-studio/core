# The command line

`bgs` is the command line for a game. `bgs --help` lists every option.

| Command               | What it does                                                                        |
| --------------------- | ----------------------------------------------------------------------------------- |
| `bgs create <folder>` | Makes a folder with a small game to start from                                      |
| `bgs dev [folder]`    | Opens a game in the [Studio in the browser](STUDIO.md)                              |
| `bgs studio`          | Opens the Studio with all your games                                                |
| `bgs play [folder]`   | Plays a game in the terminal                                                        |
| `bgs build [folder]`  | Builds the bundle of a game, and plays a match with it                              |
| `bgs simulate`        | Lets bots play many matches ([METRICS.md](METRICS.md#simulations-and-their-charts)) |
| `bgs upload`          | Sends a build or a report to the platform                                           |
| `bgs login`           | Stores an upload key                                                                |

## Start a new game

```sh
bgs create my-game
```

The command creates a folder with Pig, a small dice game with rules, an HTML client, assets, and tests. It needs no network and no git. With `--git`, it also starts a git repository. `--name` sets the name of the game.

The folder is a pnpm workspace in the layout of every game ([decisions/projects.md](decisions/projects.md)):

- `game.json` says what the game is: its name, description, plugins and tags. Its `id` must equal the `id` in the rules. The parts of the game are in [standard places](GAME_FOLDER.md#the-standard-places), so the file does not list them. The folder of the game gives its address in the Studio, so two games with the same `id` can be open together, and each keeps its own settings.
- `core` has the rules and their tests. It knows nothing about the screen.
- `client/dom` shows what one player may know, and decides how they play. It needs only the types of the core.
- `client/assets` has the pictures.

`bgs create my-game --client pixi` adds a client that draws with Pixi, in `client/pixi`. It works for a new game and for one that exists.

`pnpm dev` in the folder opens the game in the Studio. The folder can also be inside of a repository with other games. Then remove its `pnpm-workspace.yaml`, and add `core` and `client/*` to the workspace of the repository.

## Play in the terminal

```sh
bgs play games/tic-tac-toe
```

`bgs play` runs a match in the terminal: you against computer players, with the first client of kind `terminal`. The computer players are the first bot of the game, or a random player. `--client <name>` chooses another client for the terminal, and `--seed <text>` plays the match of that seed again. The match ends with its result, or when the input ends, for example with Ctrl+D.

A client for the terminal gets a `TerminalHost` instead of an element: it writes text, and reads the lines that the player types. The terminal kit, `@boardgame-studio/renderer-kit-terminal`, has a numbered list of answers, a question that asks again until the answer is good, text that wraps, and tables. Tic-tac-toe has one, in `client/terminal`. `startTerminalRenderer` of the renderer testkit tests such a client without a terminal: it types lines and keeps what the client writes.

## Build a bundle

```sh
bgs build games/hearts
```

`bgs build` writes the bundle of a game to the folder of its version, such as `.bgs/0.3.0/build`, or to the folder of `--out`: the rules and the bots as modules without imports, the built clients, the assets, and a manifest with the hash of every file. Then it loads the bundle and plays a match with it. Each version keeps its last build, so that you can [choose it for a playtest](STUDIO.md#play). `bgs dev .bgs/0.3.0/build` opens the bundle in the Studio. [BUNDLE.md](BUNDLE.md) describes the format.

It asks what the build changes, and writes the next version to `game.json`:

```text
The version is 0.3.0. What does this build change?
  1  patch  0.3.1     a repair
  2  minor  0.4.0     something new
  3  major  1.0.0     the game plays differently
  4  keep   0.3.0     the same version
Choose 1 to 4, or press Enter to keep it:
```

- `--patch`, `--minor`, `--major` and `--keep` answer the question.
- Without a terminal, as in a script, the version stays.
- When the build fails, `game.json` gets its version from before back.
- `bgs dev` and `bgs simulate` never ask, and never change the version.
- A game in version 1 to 3 of `game.json` has no version, so there is no question.

Some changes need a **major version**, such as `2.0.0` after `1.3.0`. Below `1.0.0` a minor version is enough:

- the fewest or the most players;
- the `version` of the rules;
- an option that is gone, takes other values, or has no default any more, and a new option without a default.

`bgs build` compares with your build before, says which of these changed, and marks the version that fits. You can still choose another one. The platform compares with the builds that it has, and refuses an upload whose version does not fit. Bots, metrics, clients, texts and images can change in any version. A change of how the game plays, such as other points, shows only when you raise the `version` of the rules.

## Upload builds and results

With an upload key, `bgs` sends builds and results of simulations to the platform.

1. Make an upload key on the settings page of the platform, and choose what it may do: upload builds, results, or both. No key can release a build or read anything.
2. Paste it in the settings of the Studio, or run `bgs login --upload-key`. It goes to `~/.boardgame-studio/.env`. The Studio app keeps its own keys encrypted instead, so `bgs` in a terminal does not find those.

```sh
bgs build --upload
bgs upload --build 0.3.0
```

`bgs build --upload` sends the finished build, and `bgs upload --build` one that you made before. Your code stays on your computer. Only `analytics.json` goes beside the build, because it chooses the charts on the platform: after a change of it, upload the same build again. The first build makes the game on the platform. Only you see a build there, until you release it on the page that the command prints. The platform takes each version of a game once.

```sh
bgs simulate --matches 5000 --upload
bgs upload
bgs upload "2026-12-23 17-05-09"
```

`bgs simulate --upload` sends its report to the Simulation Lab. Only you see it there, and you can compare it with other results and with the real matches of the build.

- `bgs upload` sends the newest report of the current folder, or the one that you name. The same report twice gives one result.
- The platform must have the build that the bots played, so run `bgs build --upload` first. Otherwise it refuses the result.
- When an upload fails, the report stays on your computer, and the command ends with the code 1.
- The platform takes a report of up to 5 MB, which is about 10,000 matches. A game that tracks many metrics reaches it earlier.
- On a build server, set the key as the variable `BGS_UPLOAD_KEY` instead. It wins over the stored key.
- `BGS_PLATFORM_URL`, in the environment or in the same file, sends to another platform.
