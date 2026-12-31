# Boardgame Studio

The Studio runs a game while you develop it.

## Start a new game

```sh
bgs create my-game
```

The command creates a folder with Pig, a small dice game with rules, an HTML client, assets, and tests. It needs no network and no git. With `--git`, it also starts a git repository. `--name` sets the name of the game.

The folder is a pnpm workspace in the layout of every game ([decisions/projects.md](decisions/projects.md)):

- `game.json` says what the game is: its name, description, plugins and tags. Its `id` must equal the `id` in the rules. The parts of the game are in [standard places](#the-game-folder), so the file does not list them. The folder of the game gives its address in the Studio, so two games with the same `id` can be open together, and each keeps its own settings.
- `core` has the rules and their tests. It knows nothing about the screen.
- `client/dom` shows what one player may know, and decides how they play. It needs only the types of the core.
- `client/assets` has the pictures.

`bgs create my-game --client pixi` adds a client that draws with Pixi, in `client/pixi`. It works for a new game and for one that exists.

`pnpm dev` in the folder opens the game in the Studio. The folder can also be inside of a repository with other games. Then remove its `pnpm-workspace.yaml`, and add `core` and `client/*` to the workspace of the repository.

## The game folder

The Studio and `bgs build` find each part of a game in its standard place. The decision is [decisions/projects.md](decisions/projects.md).

| Part       | Place                                             | Notes                                                                                                       |
| ---------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Rules      | `core/src/rules/index.ts`                         | The only part that a game must have                                                                         |
| Bots       | `core/src/bots/index.ts`                          |                                                                                                             |
| Metrics    | `core/src/metrics/index.ts`                       |                                                                                                             |
| Tutorial   | `core/src/tutorial/index.ts`                      | A match that teaches the game, step by step                                                                 |
| Clients    | `client/<name>/src/index.ts`                      | `dom` is shown as HTML, `pixi` as Pixi, `three` as 3D, `terminal` as Terminal, and others by their own name |
| Shared art | `client/shared`                                   | Code that several clients use. It is no client                                                              |
| Assets     | `client/assets/`                                  |                                                                                                             |
| Cover      | `client/assets/cover.png`, `.jpg` or `.webp`      | At most 2 MB                                                                                                |
| Background | `client/assets/background.png`, `.jpg` or `.webp` | At most 2 MB                                                                                                |
| Guides     | `docs/guides/*.md`                                | The first heading is the title. `rules.md` comes first, and the others follow by name                       |
| Charts     | `analytics.json`                                  | How the platform shows the metrics                                                                          |

So a whole `game.json` can be:

```json
{
  "manifestVersion": 4,
  "id": "hearts",
  "name": "Hearts",
  "description": "Avoid the hearts, or take them all.",
  "version": "0.1.0",
  "platform": "^0.1.0",
  "tags": ["cards"]
}
```

`version` is the version of the game for people: three numbers, such as `1.2.0`. It names the build (`hearts@1.2.0+taA5U5MG9qHs`). `bgs build` asks what a build changes and writes the next one here, or you change it yourself. A common way is the last number for a repair, the middle one for something new, and the first one for a game that plays differently. The whole number `version` in the rules is another one: it says whether a saved match still fits.

A part can be somewhere else when `game.json` names its path, in `rules`, `bots`, `metrics`, `tutorial`, `clients`, `assets`, `cover`, `background` or `guides`. A part has one place: the build stops when `game.json` names one and the standard place has another. It also stops when a standard folder has no `index.ts`, a path does not exist, a guide has no heading, or an image has another type or is too large. The message names the file and what to do.

This is version 4 of `game.json`. In versions 1 to 3 the file must name every part, and a part that it leaves out is one that the game does not have. Such games still open. To move one from version 3, set `manifestVersion` to 4 and remove the paths that are the standard ones.

## Colors of the pieces

A game whose players have pieces can let them choose a color. List the colors in `game.json`, at least one for each player:

```json
"colors": [
  { "id": "red", "name": "Red", "value": "#e53935" },
  { "id": "blue", "name": "Blue", "value": "#1e88e5" }
]
```

The form for a new playtest then asks for the color of each seat, under **More settings**. Nobody can have a color that another seat has, and a seat without a choice gets the first one that is free. On the platform each player chooses their own, and the first one to choose a color has it.

A color is only for the eyes. Clients get it with every update, beside the names ([CLIENTS.md](CLIENTS.md)). The rules, the bots, and saved matches do not know it, so a color must not mean anything in the rules, such as who starts.

## Renderers

A game can have several clients: the renderers in its `client` folder, or in packages. The first one is the default, in the order of the table above and then by name. `defaultClient` in `game.json` names another default, such as `"Pixi"`. When a game has several, choose one under **Renderer** in the form for a new playtest, or in the tools during a match. The match continues from where it is with the other renderer, and the Studio remembers the choice for the game. The tabs of the tools talk to the core, so they work the same with every renderer.

To use a package, or to choose the names and the order, list the clients in `game.json`. Then only those are built, and `bgs build` mentions a folder in `client` that the list leaves out.

```json
"clients": [
  { "name": "Text", "kind": "browser", "package": "pig-text" },
  { "name": "Classic", "kind": "browser", "module": "client/classic/src/index.ts" }
]
```

- `package` is an npm package, and a dependency of the game, as a plugin is. It can live in another folder or repository, for example with `pnpm add ../pig-text`.
- `module` is a file of the game folder. It can be in a package of its own inside the game, as the clients in the standard places are: the Studio finds the dependencies of each file from its nearest `package.json`, and the SDK and the plugins from the package of the rules.
- `kind` is `browser` or `terminal`. The Studio runs `browser` renderers, and `bgs play` runs `terminal` ones.

The default export is a renderer from `defineRenderer`. [CLIENTS.md](CLIENTS.md) explains how to write one. A game without clients shows a list of its commands. [decisions/clients.md](decisions/clients.md) explains the boundary between the core and a renderer.

## Everything in one folder for each version

What the tools make for a game is in `.bgs` in its folder, sorted by the `version` in `game.json`. A game without a version uses `0.0.0`. Git ignores `.bgs`.

| Folder                   | What is in it                                                            |
| ------------------------ | ------------------------------------------------------------------------ |
| `.bgs/0.3.0/build`       | The last build of the version                                            |
| `.bgs/0.3.0/playtests`   | Each playtest, as it was left or as it ended                             |
| `.bgs/0.3.0/saves`       | The matches that you saved under a name                                  |
| `.bgs/0.3.0/simulations` | The reports of `bgs simulate`, and their pages when it ran with `--page` |
| `.bgs/cache`             | What the server of the game prepared, for a faster start                 |

The lists of the Studio show the files of all versions. Delete the folder of a version when you no longer need it.

## Build a bundle

```sh
bgs build games/hearts
```

`bgs build` writes the bundle of a game to the folder of its version, such as `.bgs/0.3.0/build`, or to the folder of `--out`: the rules and the bots as modules without imports, the built clients, the assets, and a manifest with the hash of every file. Then it loads the bundle and plays a match with it. Each version keeps its last build, so that you can [choose it for a playtest](#play). `bgs dev .bgs/0.3.0/build` opens the bundle in the Studio. [BUNDLE.md](BUNDLE.md) describes the format.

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

## Play in the terminal

```sh
bgs play games/tic-tac-toe
```

`bgs play` runs a match in the terminal: you against computer players, with the first client of kind `terminal`. The computer players are the first bot of the game, or a random player. `--client <name>` chooses another client for the terminal, and `--seed <text>` plays the match of that seed again. The match ends with its result, or when the input ends, for example with Ctrl+D.

A client for the terminal gets a `TerminalHost` instead of an element: it writes text, and reads the lines that the player types. The terminal kit, `@boardgame-studio/renderer-kit-terminal`, has a numbered list of answers, a question that asks again until the answer is good, text that wraps, and tables. Tic-tac-toe has one, in `client/terminal`. `startTerminalRenderer` of the renderer testkit tests such a client without a terminal: it types lines and keeps what the client writes.

## Open a game

Open a terminal in the folder of the game, which contains `game.json`:

```sh
bgs dev
```

The command starts a local server and opens the Studio in the browser. `bgs --help` lists the options. Only your computer can reach the server.

## All your games

One Studio is enough for all your games, wherever they are on your computer:

```sh
bgs studio
```

The Studio shows a list of your games. A game gets into the list when you open it with `bgs dev`, or when you add its folder in the Studio. You can also add a folder that contains several games, up to three folders deep. Removing a folder from the list does not change its files.

The Studio uses one port, for example `http://localhost:4700`. Each game has a stable address there, such as `/games/hearts`, so you can keep a bookmark, reload the page, and use several games in different tabs. The address comes from the name of the game folder, or of the folder above for a folder named `core`. When two folders have the same name, the later one in the list gets a number, such as `/games/hearts-2`. **All games** leads back to the list. A game with a problem says what is wrong.

The Studio is made for Chrome. The game itself runs in a frame at `<game>.localhost` on the same port, so it is kept apart from the Studio.

All games in one Studio need the same version of the platform as the Studio.

The list is in `.boardgame-studio` in your home folder. The variable `BGS_HOME` sets another folder.

To work on the Studio with the reference games, clone [boardgame-studio/games](https://github.com/boardgame-studio/games) and run `bgs dev` there.

### For the Studio app

`bgs serve` runs one game for the Studio app, which starts the `bgs` that is installed in the game. It does not read or change the list of your games.

- It opens no port, so that it can run in a sandbox. The app holds the port, names it with `--port`, and passes each connection as a stream of HTTP/2 through a pipe, the file descriptor 3.
- It prints one line of JSON when the game is ready. `readServedGame` of `@boardgame-studio/studio-protocol` reads it, and says when the app and the game do not fit together.
- It stops when its standard input ends. So it also ends when the app crashes, and a script must keep the input open.

For its other pages, the app runs `bgs build`, `bgs upload`, and `bgs simulate --progress`, with `--build` when the designer chose a build. It prints lines of JSON while it plays: how many matches are over in all and in each thread. `readSimulationProgress` of `@boardgame-studio/studio-protocol` reads them.

## Settings and keys

**Settings**, above the list of games and beside the account in the Studio app, holds the settings of the local server for all games:

- the port, which applies the next time the Studio starts, unless `--port` names one;
- the time that a computer player has for one move (5 seconds by default);
- the model for the AI features of the Studio.

They are in `settings.json` in `.boardgame-studio` in your home folder.

The page can also store your key for Anthropic. It goes to `.boardgame-studio/.env`, which only you can read, outside every game folder. The variable `ANTHROPIC_API_KEY` in the terminal that starts the Studio wins over the stored key. Without either, the server uses a sign-in of `ant auth login`. The Studio shows only where the key comes from, never the key itself. Only the local server calls Anthropic, with `POST /api/ai/messages`. A game page cannot reach the API of the server, so game code can never read or use the key.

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

## Play

Choose how you want to play, and start:

- **With bots** gives the other seats to bots. **Against yourself** gives you all the seats. You can also choose for each seat, and mix both.
- **Build** says what you play. **Latest** is your files as they are now, and follows when you save. Below it are your builds, the newest first. All of them share the playtests and saved matches of the game.
- **More settings** has the names, the colors and the seed, and a bot for your own seat. The same seed and settings always give the same start.

The bar above the match shows the players in the order of their seats, and marks who is at turn. It is always one row: when not all of them fit, it shows only the current player, and a click on them lists the others. A game with sound also has a speaker button there. One click turns all sound off or on, and the menu beside it has a volume for effects and one for music. On a phone there is only the button. The Studio remembers them for all games. A browser plays sound only after you have clicked once.

| Control  | What it does                                                         |
| -------- | -------------------------------------------------------------------- |
| Restart  | Starts again with the same settings                                  |
| Undo     | Takes back one command, and pauses                                   |
| Pause    | Stops the computer players and the time limits                       |
| Show as  | Keeps the picture of one player, also when it is not their turn      |
| Screen   | Shows the game as on another screen                                  |
| Renderer | Shows the match with another renderer of the game, if it has several |

The tools beside a match start as a narrow bar of icons, so that the game has the room. The first icon opens them, and they stay open until the match closes. Drag their border to change their size, which the Studio remembers. Drag it past a point, or double-click it, and only the icons are left again.

**Screen** has popular phones, tablets and computers, aspect ratios such as 16:9, and two fields for any other size or ratio. **Turn it** changes between upright and sideways. The browser remembers the choice for the next match.

The button **Full screen**, at the end of the bar above a match, leaves only the game. A small tongue at the top shows the bar again, also with the way back. Escape ends it too.

A phone has one bar below the match instead: undo, pause, restart and leave, or the controls of a replay. The other tools are for a bigger screen.

The Studio keeps each playtest as it goes on, from the first move, in `.bgs/<version>/playtests`. To keep one position under a name, use the tab **Saves** during the match. Below the form for a new playtest, **Continue a match** lists what has no end yet: playtests that you left, and saved positions. **Replays** lists all of them, also the finished ones and those of one build, to watch them again. A playtest waits while you watch a replay, and goes on when you close it.

When the game has a [tutorial](GAME_SDK.md#a-tutorial), **Learn to play** starts it, with you in the first seat and bots in the others. What you read is above the game, unless the client of the game shows it itself. Undo, saves and replays work as in any match.

When the game has rules or a player aid, a button for each one is next to its name. It opens the text in a drawer next to the table. The [SDK guide](GAME_SDK.md#rules-for-the-players) explains how a game adds them.

A game can have its own computer players. The file under `bots` in `game.json` lists them with [`defineBots`](GAME_SDK.md), and the Studio shows their names. A module without that list offers each exported object with a `chooseCommand` method, under the name of the export. `findBots` of the SDK reads both the same way for every host. A game with `getAvailableActions` also has a computer player that plays at random. The bots of the game think in a worker of the game page, which imports the `bots` file again, so they keep no state shared with the page.

## Change the game

Save a file, and the Studio loads the game again. The match continues:

- After a change of a client or an asset, it continues where it was.
- After a change of the rules, the Studio plays all commands again with the new rules. When the new rules refuse a command, the match continues from the position before it.

The Studio shows mistakes in the code, broken assets, and problems with `game.json`. When the rules contain an endless loop, the Studio offers to load the game again. This works in Chrome and in other browsers that run each website in its own process.

## Look inside

| Tab         | What it shows                                                                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------- |
| Log         | The moves in the words of the game, as the player on the screen may read them. A click opens the replay at that move |
| Commands    | The available actions of each player. Send one, or write your own as any player                                      |
| Timeline    | All commands and events with their fields, and who can see each event. A button copies a move as JSON                |
| State       | The complete state with all secrets. Changes since the last revision are marked                                      |
| Player view | Exactly what the game tells one player                                                                               |
| Saves       | Matches under a name. They are files in `.bgs/<version>/saves`                                                       |

In **Log** and **Timeline**, each player has a color, the same one as in the graphs of a replay. **Log** and **Timeline** have the same search: a text, a player, and a type of command or event. In a replay, two arrows go from hit to hit, and the drawer below the game marks them.

In the **Timeline** of a replay, you can give colors to moves. Select them with their boxes, a range with Shift, or everything that the search shows with the box on top. Then choose a suggested color, or any from the color wheel. In the drawer, most of the mark of such a move has your color, and its foot has that of the player. Only your browser keeps these colors, in its local storage.

A click on a player in the bar at the top shows the match as that player sees it. In a playtest, a second click follows the turns again. A small tab in the middle of their edge opens and folds the tools and the drawer.

The button **About this match** has the players, the seed and the options.

## Replays

In the Studio app, the page **Replays** has two views: the matches that people played, and those of each simulation.

A saved match can be watched again. Open it with **Replay**, or open a downloaded file. You can play, stop, go step by step, jump to a revision, change the speed, and watch as any player.

The controls are in a drawer below the game. Open it to see the whole match on one line of time:

- **Moves:** one row for each player, with a mark for each move.
- **Graphs:** one for each metric, with a line for each player, and the values at the move on the screen beside it. A crown marks who is ahead, if the metric has `best`. There are turns, moves and choices for every game, and all [metrics](GAME_SDK.md#metrics) of yours. Without a choice of yours under **Graphs**, those with `timeline` show. The browser remembers your choice for each game.

Point at the rows to read a move, and click to open it. Drag the edge of the drawer to change its height, and zoom in on a long match. The titles and the order under **Graphs** come from [`analytics.json`](GAME_SDK.md#simulations-and-their-charts), which can also hide a number. The match is measured when you first open the drawer.

When the rules have changed since the recording, the replay shows the first place where they give another match.
