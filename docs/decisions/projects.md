# Projects

## A game is a folder

A game is a folder with a `game.json` and a `package.json`, and nothing else is required. It can be a plain folder, a git repository, or one of several games in a repository. Playing, testing, saving and simulating work without git.

```text
hearts/
├── game.json          # what the game is
├── analytics.json     # which charts to show (optional)
├── core/              # rules, bots, metrics, a tutorial and their tests. It knows nothing about pictures
├── client/
│   ├── shared/        # what several clients use: names, colors, the choice in progress
│   ├── assets/        # images, with the cover and the background
│   ├── dom/           # each client is a package of its own
│   └── pixi/
└── docs/guides/       # guides for the players
```

- **Each part has a standard place,** listed in [GAME_FOLDER.md](../GAME_FOLDER.md#the-standard-places). `game.json` says what the game is, and where a part is only when it is elsewhere. Only the rules are required.
- **A mistake stops the build,** and the message names the file and what to do. A client that `game.json` leaves out is only mentioned, because an unfinished client is no mistake.
- **One checker decides.** `completeManifest` of the SDK gets `game.json` and a way to look into the folder, so `bgs build`, `bgs dev` and the platform refuse a folder for the same reasons.
- **Guides are in `docs/guides`,** and not in all of `docs`, so that the notes of a designer never reach the players by accident.
- **A tutorial is a part of its own,** and not a mode of the rules. It is a list of steps next to them, and `teachGame` makes a normal game out of both. So it works in every host, with undo, saves and replays, the rules stay free of it, and its texts cannot promise what the rules do not do. A client needs no change, because a lesson only leaves fewer moves in `actions`. What it cannot see are choices in progress: a client that wants to explain them shows the lesson itself.
- The id, the players and the version of the rules are in the game definition, because the engine needs them without a manifest. The `id` is in both, and must be the same.

## A plugin is a library of game elements

A plugin brings parts that several games need, such as a deck of cards: their logic, their look and their images. It does not extend the Studio.

- It is one npm package with a `plugin.json`, and it does not have to be published. A folder is enough.
- **It has levels, which are its exports:** `/core` for the mechanics, and `/dom` or `/pixi` for pictures. The core of a game may import only `/core`. The libraries of a picture level are optional peer dependencies, so a game that uses only `/core` does not install them.
- **Only a game lists plugins,** so everybody who opens it gets the same ones. A bundle keeps their versions.
- `plugin.json` says what the plugin adds, so a tool learns it without running code. An asset of a plugin has its id in front: `playing-cards:card-back`.

## The Studio

The Studio is an Electron app in [a repository of its own](https://github.com/boardgame-studio/studio), for people who code first, and later also for people who describe a game to an AI agent. The Studio in the browser stays here, for people who work in a terminal. Both show the same page around a game, the package `studio-pages`.

- **One Studio for all games.** It keeps a list of folders in the home folder of the developer.
- **Each game brings its own tools.** The Studio starts the `bgs` that is installed in the game, so a game keeps working with the version of the core that it was made with. It runs with the Node.js inside Electron, so nobody has to install one to use the Studio.
- **The app and the game have the same contract.** `studio-protocol` has one version number for the line of `bgs serve`, the messages and the local API. When the numbers differ, the app says which side to update. It does not support older contracts before the first public release.
- **`bgs serve` opens no port.** Its connections come through a pipe from the app, so it can run in a sandbox without any network.
- **`bgs serve` ends with the app,** also after a crash: it runs as long as its standard input is open.
- **It has only a small code editor, and needs no git.** The editor is for small changes, and it shows what the AI changed. For more, the Studio opens the game in VS Code or Cursor. It also shows guides and 3D models, and has buttons for the scripts of the game.
- **A game has no internet there.** Its page reaches only its own files, and not the other programs on the computer. Builds, tests, simulations and `bgs serve` run in a sandbox of the app, where the system has one.
- **An AI agent works in the folder of the game,** with the AI of their plan or their own key. It shows each change, and the designer can undo it.
- **It works without a network,** apart from installing packages, uploads and the AI.
- **Without a sandbox, it asks before it opens a folder.** An upload runs outside the sandbox, so it asks before the first one everywhere. Games of other people are for the platform, which has a sandbox.

These hold for the Studio in the browser, and the app keeps what they protect:

- **The game runs in its own frame,** on another origin: `http://<id>.localhost:4700`. The Studio talks to it with messages of `studio-protocol`, in plain JSON, and both sides check their origin and content. So:
  - the page of a game cannot use the API of the local server;
  - a broken or half loaded game does not break the Studio, and an endless loop in the rules does not freeze it. After one, the Studio uses a new address, such as `<id>--2.localhost`;
  - the Studio can give the page the size of a phone.
- **A change of a file loads the page again,** and the match repeats its commands with the new code. When the new rules refuse one, the match continues from the revision before it, and the Studio says why.
- The Studio is made for Chrome.

Who may ask the local server for what:

- **Only this computer reaches it.** It listens on `127.0.0.1`, and refuses a request that names another host, so a website cannot give its own name this address.
- **Only the Studio and programs on this computer use its API.** A request from another website or from the page of a game is refused by its origin, and a change must be JSON. There is no sign-in: whoever runs programs here is the developer.
- **Keys stay in the server.** They are in a file that only the developer can read, outside every game folder, and the API says only whether there is one.
- **It is not made for a network.** A server that others reach needs what this one leaves out: it must know who asks, take the player from that and never from a command, limit how much each person sends, and keep a record of changes.

**This is no sandbox.** A game and its plugins run with the permissions of the developer, like every project that is installed from npm. The page of the game cannot reach the Studio, but the build can read your files. Open only games that you trust. The [sandbox](bundles.md) is for bundles.

## The layout of this repository

| Folder       | What it holds                       |
| ------------ | ----------------------------------- |
| `packages/`  | The core, in groups                 |
| `plugins/`   | Our plugins, one package each       |
| `apps/`      | The Studio and the page of the game |
| `templates/` | What `bgs create` copies            |

A package in `packages/<group>/<name>` is `@boardgame-studio/<group>-<name>`. The one exception is `sdk`, the first package that a designer installs. The tools find packages by name in the workspace, and know no folders.

The reference games are in a repository of their own and install the core from npm, so they use only what an outside designer can use. Tests here play the tiny games of `packages/core/test-games`.

## What we chose not to do

- **Finding parts anywhere in the folder:** a file that was moved or copied would change the game without a word.
- **Each game must be a git repository:** it stops people who only try an idea.
- **Plugins of the Studio, for all games:** the same game would then behave differently on two computers.
- **Plugins that register themselves in code:** a tool would have to run a plugin to learn what it adds.
- **A full editor in the Studio:** designers who code have one that they like, and the others work with the agent.
- **One version of the core for all games:** less to install, but an update of the Studio could break an older game.
- **The game inside the page of the Studio:** less code, but a broken game would break the Studio too.
