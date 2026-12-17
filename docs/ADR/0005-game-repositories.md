# 5. Each game project is its own git repository

- Status: Accepted
- Date: 2026-12-17

## Context

Developers should own their games, with their own history, license, and release schedule. The Studio therefore has to load code from outside the platform repository.

A browser application cannot read a project folder or run its tests. A local program has to do that.

## Decision

### Repository layout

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

- `src/rules` imports only `game-sdk`. It never imports `src/presentation`.
- `src/presentation` can import types and constants from `src/rules`.

### Manifest

`game.json` contains the game's name and description, the paths to its parts, and the supported platform versions. It is JSON, so a tool can read it without running the game's code.

The game ID, rules version, and player range stay in the game definition, because the engine needs them without a manifest.

### From clone to Studio

```sh
git clone <game repository>
cd my-game
pnpm install
pnpm bgs dev
```

`bgs dev` reads the manifest, builds the game, starts a local server, and opens the Studio in the browser. The CLI is a development dependency of the game, so each game chooses its platform version. `bgs` is a working name.

### Versions

- All platform packages are released together with the same version number.
- The manifest declares the supported platform versions as a range. The CLI refuses a version outside the range and explains why.
- The rules version is an integer that the author increases, as described in [ADR 2](0002-determinism.md). A git commit identifies the exact code. Replays and simulation reports store both.

### Before the first public release

- Until M3, CI packs the platform packages and installs them into a copy of the template outside the monorepo.
- From M3, packages are published to npm as prereleases.

### Reference games

Reference games live in `packages/game-examples/` in the platform repository and use the same layout. A change to the SDK and the games can then go into one pull request. A separate template repository proves that the external workflow works.

### Trust

Locally, a game runs with the developer's own permissions and without a sandbox, like any project installed from npm. The documentation must say so clearly. A self-hosted server runs only games that its owner trusts. A sandbox arrives with the AI Design Agent in Phase 10.

## Consequences

- The SDK needs stable packages and clear compatibility rules earlier than it otherwise would.
- The game and the Studio must share one copy of each platform package. The CLI has to ensure that.
- One version number for all packages is simple, but some packages will get releases without changes.
- Comparing two versions of a game means checking out two commits, each with its own dependencies.

## Alternatives considered

- **All games in the platform repository.** Outside developers would have to fork the platform.
- **The Studio clones a git URL.** This is convenient, but it runs unknown code with one click. We can add it later with a clear warning.
