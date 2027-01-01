# The Studio in the browser

The Studio runs a game while you develop it. `bgs dev` opens it in the browser. The [Studio app](https://github.com/boardgame-studio/studio) shows the same page around a match, and has more pages for a game.

The [command line](CLI.md) has the other commands, and [GAME_FOLDER.md](GAME_FOLDER.md) says what belongs in the folder of a game.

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

When the game has a [tutorial](TEACHING.md#a-tutorial), **Learn to play** starts it, with you in the first seat and bots in the others. What you read is above the game, unless the client of the game shows it itself. Undo, saves and replays work as in any match.

When the game has rules or a player aid, a button for each one is next to its name. It opens the text in a drawer next to the table. [TEACHING.md](TEACHING.md#rules-for-the-players) explains how a game adds them.

A game can have its own computer players. They are in a list made with [`defineBots`](BOTS.md#list-the-bots), and the Studio shows their names. A module without that list offers each exported object with a `chooseCommand` method, under the name of the export. `findBots` of the SDK reads both the same way for every host. A game with `getAvailableActions` also has a computer player that plays at random. The bots of the game think in a worker of the game page, which imports the `bots` file again, so they keep no state shared with the page.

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

The text can also ask for a field: `company: "longshot"` finds each command or event where it has this value, at any depth. Without the quotes, a part of the value is enough. Numbers can be compared, as in `price: >20`, and a name alone, as in `price:`, finds all that have the field. Several of them must fit the same command or event, so `type: "BOUGHT" price: >20` finds only the dear purchases. While you type, a list suggests the fields, types and values of this match, and in how many moves each one is. With types chosen in the list beside it, it suggests only what these types have.

In the **Timeline** of a replay, you can give colors to moves. Select them with their boxes, a range with Shift, or everything that the search shows with the box on top. Then choose a suggested color, or any from the color wheel. In the drawer, most of the mark of such a move has your color, and its foot has that of the player. Only your browser keeps these colors, in its local storage.

A click on a player in the bar at the top shows the match as that player sees it. In a playtest, a second click follows the turns again. A small tab in the middle of their edge opens and folds the tools and the drawer.

The button **About this match** has the players, the seed and the options.

## Replays

In the Studio app, the page **Replays** has two views: the matches that people played, and those of each simulation.

A saved match can be watched again. Open it with **Replay**, or open a downloaded file. You can play, stop, go step by step, jump to a revision, change the speed, and watch as any player.

The controls are in a drawer below the game. Open it to see the whole match on one line of time:

- **Moves:** one row for each player, with a mark for each move.
- **Graphs:** one for each metric, with a line for each player, and the values at the move on the screen beside it. A crown marks who is ahead, if the metric has `best`. There are turns, moves and choices for every game, and all [metrics](METRICS.md#metrics) of yours. Without a choice of yours under **Graphs**, those with `timeline` show. The browser remembers your choice for each game.

Point at the rows to read a move, and click to open it. Drag the edge of the drawer to change its height, and zoom in on a long match. The titles and the order under **Graphs** come from [`analytics.json`](METRICS.md#simulations-and-their-charts), which can also hide a number. The match is measured when you first open the drawer.

A playtest or a saved match belongs to the version in which it was played. When the rules have changed since then, its replay uses the build of that version, and says so. For the version that you work on, your files come first, so the replay follows your changes.

Each version keeps only its last build. When that one gives another match too, or there is none, the replay uses your files and shows the first place where the match differs.

## Settings and keys

**Settings**, above the list of games and beside the account in the Studio app, holds the settings of the local server for all games:

- the port, which applies the next time the Studio starts, unless `--port` names one;
- the time that a computer player has for one move (5 seconds by default);
- the model for the AI features of the Studio.

They are in `settings.json` in `.boardgame-studio` in your home folder.

The page can also store your key for Anthropic. It goes to `.boardgame-studio/.env`, which only you can read, outside every game folder. The variable `ANTHROPIC_API_KEY` in the terminal that starts the Studio wins over the stored key. Without either, the server uses a sign-in of `ant auth login`. The Studio shows only where the key comes from, never the key itself. Only the local server calls Anthropic, with `POST /api/ai/messages`. A game page cannot reach the API of the server, so game code can never read or use the key.

## For the Studio app

`bgs serve` runs one game for the Studio app, which starts the `bgs` that is installed in the game. It does not read or change the list of your games.

- It opens no port, so that it can run in a sandbox. The app holds the port, names it with `--port`, and passes each connection as a stream of HTTP/2 through a pipe, the file descriptor 3.
- It prints one line of JSON when the game is ready. `readServedGame` of `@boardgame-studio/studio-protocol` reads it, and says when the app and the game do not fit together.
- It stops when its standard input ends. So it also ends when the app crashes, and a script must keep the input open.

For its other pages, the app runs `bgs build`, `bgs upload`, and `bgs simulate --progress`, with `--build` when the designer chose a build. It prints lines of JSON while it plays: how many matches are over in all and in each thread. `readSimulationProgress` of `@boardgame-studio/studio-protocol` reads them.
