# 5. A game project is a folder

- Status: Accepted
- Date: 2026-12-17
- Changed on the same day, before the CLI and the Studio existed. The first version said that each game project is its own git repository.
- Changed by: [ADR 9](0009-repository-layout.md), which gives a game a `core` package and its clients in `client/`, and moves the reference games to `games/`
- Changed by: [ADR 11](0011-open-core.md), which replaces the sections "Before the first public release" and "Trust"

## Context

Developers should own their games, with their own history, license, and release schedule. The Studio therefore has to load code from outside the platform repository.

Developers also work in different ways. One keeps each game in its own git repository, another keeps several games in one, and somebody who only tries an idea wants no git at all.

A browser application cannot read a project folder or run its tests. A local program has to do that.

## Decision

A game project is a folder with a `game.json` and a `package.json`. This is the only requirement. Git is optional, and the platform does not care where the folder is:

| Where the game is                    | Support                                                                |
| ------------------------------------ | ---------------------------------------------------------------------- |
| A plain folder                       | The default. The create command makes one                              |
| Its own git repository               | Recommended for a game that you keep. The create command can start one |
| One of several games in a repository | Each game has its own folder. `bgs dev` runs in it, or above it        |

Three rules keep more options open for later:

1. **The Studio does not know where a game comes from.** It gets project information, files, and jobs only through the API of the local server.
2. **The server gets the path of the game folder.** It never assumes that this is the root of a repository.
3. **Git is an addition.** Playing, testing, saving, and simulating work without it. A feature that compares versions of the code can need git, and then says so clearly.

### Folder layout

```text
my-game/
├── game.json            # manifest
├── package.json
├── src/
│   ├── rules/           # exports the game definition
│   ├── presentation/    # exports the presentation adapter
│   └── agents/          # computer players (optional)
├── assets/
└── test/
```

- `src/rules` imports only `sdk`. It never imports `src/presentation`.
- `src/presentation` can import types and constants from `src/rules`.

### Manifest

`game.json` contains the game's name and description, the paths to its parts, and the supported platform versions. It is JSON, so a tool can read it without running the game's code.

The game ID, rules version, and player range stay in the game definition, because the engine needs them without a manifest.

### From folder to Studio

```sh
cd my-game
pnpm install
pnpm bgs dev
```

`bgs dev` reads the manifest, builds the game, starts a local server, and opens the Studio in the browser. The CLI is a development dependency of the game, so each game chooses its platform version. `bgs` is a working name.

The API of the server gives access only to files in the game folder. The build can also read installed packages, which a repository with several games often keeps in a folder above.

### One Studio for all games

A developer can have games in many folders and repositories, and needs only one running Studio. `bgs studio` starts a small server with a list of all games. The list contains the paths of folders, and is in the home folder of the developer. `bgs dev` uses the same server, adds its folder to the list, and opens the game directly.

The developer uses one address with one port, such as `http://localhost:4700`. The Studio stays loaded on this address, and each game has a stable address in it: `/games/<id>`. The id comes from the name of the game folder: lowercase letters, digits and single hyphens. When two games would get the same id, the later one in the list gets a number, such as `hearts-2`. The list keeps its order, so a game keeps its id between runs.

Each game that the developer opens still gets its own server, but nobody opens that server directly. The Studio forwards to it:

- the page of the game and everything it loads, at `http://<id>.localhost:4700`;
- the API of the game, at `http://localhost:4700/api/games/<id>/…`.

The server of a game knows only this game, so the three rules above stay true, and several games can run at the same time. The Studio reaches a game only through these two addresses. So the servers of the games can later run in the cloud, and the Studio does not change.

The Studio is made for Chrome. Chrome sends every name that ends with `.localhost` to this computer.

The Studio opens only games with its own platform version. Later, it can start the CLI that is installed in the folder of the game instead.

### Versions

- All platform packages are released together with the same version number.
- The manifest declares the supported platform versions as a range. The CLI refuses a version outside the range and explains why.
- The rules version is an integer that the author increases, as described in [ADR 2](0002-determinism.md). Replays and simulation reports store it.
- When the folder is in a git repository, they also store the commit and whether the game had changes that were not committed. Without git, the exact code is unknown, and the Studio says so.

### Before the first public release

Replaced by [ADR 11](0011-open-core.md): there is no public release, and nothing goes to npm.

- Until M3, CI packs the platform packages and installs them into a copy of the template outside the monorepo.
- From M3, packages are published to npm as prereleases.

### Reference games

Reference games live in `packages/game-examples/` in the platform repository and use the same layout. A change to the SDK and the games can then go into one pull request. A separate template repository proves that the external workflow works.

### Trust

Changed by [ADR 11](0011-open-core.md): there is no self-hosted server, and a hosted game always runs in the platform's sandbox, from M5.

Locally, a game runs with the developer's own permissions and without a sandbox, like any project installed from npm. The documentation must say so clearly. A self-hosted server runs only games that its owner trusts. A sandbox arrives with the AI Design Agent in Phase 10.

## Consequences

- The SDK needs stable packages and clear compatibility rules earlier than it otherwise would.
- The page that runs the game must contain one copy of the SDK. The CLI takes it from the game folder, and refuses a version that differs from its own. The Studio is a separate page, as described in [ADR 6](0006-game-frame.md).
- One version number for all packages is simple, but some packages will get releases without changes.
- Comparing two versions of a game needs git. It means checking out two commits, each with its own dependencies.
- Without git, a developer can lose work and cannot return to older code. The documentation recommends git for every game that is more than an experiment.
- We have to test all three places of a game.

## Alternatives considered

- **Each game must be its own git repository.** This was the first decision. It makes every version identifiable, but it stops people who try an idea or keep several games together, and the platform gains little from it.
- **All games in the platform repository.** Outside developers would have to fork the platform.
- **The Studio clones a git URL.** This is convenient, but it runs unknown code with one click. We can add it later with a clear warning.
- **Projects in the cloud.** Nobody would have to install anything, but it needs accounts, hosting, and isolation of foreign code. A hosted service could later offer the same API as the local server.
