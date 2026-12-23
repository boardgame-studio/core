# Architecture

Boardgame Studio lets a developer write a board game's rules once and then run them in tests, simulations, a local browser, and a hosted match.

This page is the entry point. The [decision records](#decision-records) explain the reasons behind it. The [roadmap](ROADMAP.md) shows what comes next. The first development plan is kept in [docs/history](history/), and where it disagrees with this page or a decision record, it is out of date.

To write a game, read the [Game SDK guide](GAME_SDK.md). To write a client that shows it, read the [client guide](CLIENTS.md). To run it and to add clients, read the [Studio guide](STUDIO.md). To share parts between games, read the [plugin guide](PLUGINS.md). The [accessibility guide](ACCESSIBILITY.md) describes keyboard control and screen readers.

Most packages named here do not exist yet. They are added when a task needs them.

## Scope

| Supported first                                                  | Deferred                          |
| ---------------------------------------------------------------- | --------------------------------- |
| Turn-based strategy, card, grid, hex, and worker placement games | Real-time action games            |
| Hidden information and randomness                                | Complex physics                   |
| Play, simulations and playtests on the designer's own computer   | General-purpose 3D                |
|                                                                  | Spectators                        |
|                                                                  | Hosted matches, in a sandbox (M5) |

The reference games are Tic-tac-toe, Oware, Hearts, Ne ljuti se čoveče, Tablić, and Gem Rivals.

## How a move travels

A client receives what one player may know, and sends commands. It decides everything else: the look, the gestures, the layout, and the choice in progress. [ADR 8](ADR/0008-renderer-owns-experience.md) explains this boundary.

```mermaid
flowchart LR
    CLIENT[Client] -- command --> HOST[Host]
    HOST -- command --> ENGINE[State Engine]
    ENGINE -- calls --> RULES[Game core]
    ENGINE -- state and events --> HOST
    HOST -- "update: player view, actions, player events" --> CLIENT
    CLIENT -- shown --> HOST
```

1. A client sends a command of the game, such as `{ type: 'PLAY', card: 'escort', front: 'sky' }`. How the player chose it, with a click, a drag, or a key, is the client's choice.
2. The host gives the command to the engine, together with the player's identity.
3. The engine runs the rules, which return a new state and events, or a rule error.
4. The rules filter the state and the events for each player. The host sends each client an update with the player's view, actions, and events.
5. The client shows the change, and reports when it is shown.

In a hosted match, steps 2 to 4 run on the server. In a local match, they run in the browser.

A client can be a page in the browser, a 3D scene, or a program in a terminal. Each is its own package in the `client` folder of the game, and speaks the renderer protocol. [CLIENTS.md](CLIENTS.md) explains how to write one. Clients share code only through libraries: the DOM kit, the Pixi kit and the terminal kit, the levels of plugins, and the `client/shared` package of a game ([ADR 10](ADR/0010-no-scene-toolkit.md)).

## Three kinds of state

| State        | Owner                      | Contents                                                  | Hidden information     |
| ------------ | -------------------------- | --------------------------------------------------------- | ---------------------- |
| Game State   | State Engine               | Everything the rules need                                 | Yes                    |
| Player View  | Game rules, for one player | What that player may know                                 | Only what they may see |
| Client state | Client                     | The choice in progress, layout, camera, hover, animations | Only what they may see |

Example from Hearts:

- **Game State** holds all four hands.
- **Ana's Player View** holds Ana's cards and the number of cards in the other hands.
- **Ana's client** holds the three cards that she has marked to pass, and how far a card has moved in its animation.

## Packages

An arrow means "may import". The diagram leaves out direct imports of `sdk` by the runtimes.

```mermaid
flowchart BT
    SDK[sdk]
    ENGINE[core-engine] --> SDK
    CORE[Game: core] --> SDK
    CORE --> PCORE[Plugin: core]
    PROTOCOL[renderer-protocol] --> SDK
    KITDOM[renderer-kit-dom]
    KITPIXI[renderer-kit-pixi]
    KITTERM[renderer-kit-terminal]
    SHARED[Game: client/shared] --> CORE
    DOM[Game: client/dom] --> SHARED
    DOM --> KITDOM
    DOM --> PROTOCOL
    DOM --> PDOM[Plugin: dom]
    PIXI[Game: client/pixi] --> SHARED
    PIXI --> KITPIXI
    PIXI --> PROTOCOL
    PIXI --> PPIXI[Plugin: pixi]
    TERM[Game: client/terminal] --> CORE
    TERM --> KITTERM
    TERM --> PROTOCOL
    RKIT[renderer-testkit] --> PROTOCOL
    HEADLESS[runtime-headless] --> ENGINE
    BATCH[runtime-batch] --> HEADLESS
    BATCH --> SANDBOX[runtime-sandbox]
    LOCAL[runtime-local] --> ENGINE
    LOCAL --> PROTOCOL
    GAMEPAGE[Game page] --> LOCAL
    STUDIO[apps/studio] -. messages .-> GAMEPAGE
    CLI[studio-cli] -->|contains the build of| GAMEPAGE
    CLI -->|contains the build of| STUDIO
    CLI --> SDK
    CLI -->|reads game folders with| PROJECT[studio-project]
    PROJECT --> SDK
    CLI -->|bgs play| LOCAL
    CLI -->|simulations in workers| BATCH
```

A client imports only the types of the core, and its shared package. The kits need nothing of the platform.

These rules always hold:

- The engine, the SDK, and the core of a game work without a browser, Node.js, React, or a client.
- A client never sees the game state. It knows only the view of its player, the commands it may send, and the events for its player.
- The core of a game knows no client, and the shared parts of the clients know no technology of pictures.
- The engine does not know about runtimes, and no platform package knows a specific game or plugin.

The exact list is in [`tooling/boundaries/layers.js`](../tooling/boundaries/layers.js). `pnpm check` fails on a forbidden import, a circular import, or a package that is missing from the list.

## Conventions

### Naming

- A package in `packages/<group>/<name>` is named `@boardgame-studio/<group>-<name>`, as [ADR 9](ADR/0009-repository-layout.md) says. Names use lowercase words with hyphens.
- A package exports its public API from `src/index.ts`. Other packages never import its internal files.
- Commands use the imperative: `PLAY_CARD`. Events use the past tense: `CARD_PLAYED`.

### Errors

There are two kinds of failure, and they are handled differently.

- **Expected failures are returned as values.** An illegal move returns a rule error with a stable `code`, a `message` for people, and optional JSON `details`. Programs check the code, never the message.
- **Bugs are thrown.** Examples are a game that returns invalid state, or a call to an API in the wrong order. Thrown platform errors also have a stable `code`.

Codes use uppercase words with underscores, such as `NOT_YOUR_TURN`. Changing a code is a breaking change. A rule error must not reveal hidden information.

### Data from outside

Data that crosses a trust boundary is checked at run time with Zod. This includes network messages, saved files, manifests, and commands from a client.

### Versions

- All platform packages share one version number and follow [Semantic Versioning](https://semver.org). Before 1.0, a minor version can contain breaking changes.
- A game's rules have their own integer version. See [ADR 2](ADR/0002-determinism.md).
- Saved formats and network messages contain a format version.
- Dependencies are pinned to exact versions, and the lockfile is committed.

### Tests

- Tests are in `test/` inside each package and use Vitest. Property tests use fast-check, and browser tests use Playwright.
- Browser tests are in `test/browser/`. Run `pnpm exec playwright install --only-shell chromium` once before the first `pnpm test:browser`.
- The tests of the platform play the tiny games of `packages/core/test-games` (Marks and Swap), never an example game, so the example games can leave the repository.
- Every bug fix comes with a test that fails without the fix.
- Tests do not depend on the clock, the network, or an unseeded random number. A failing random test prints its seed.
- Every game has tests for setup, legal moves, illegal moves, the end of the game, and player privacy.
- End-to-end tests are in `test/e2e/`. They run the built CLI and a real browser. Run `pnpm build` before `pnpm test:e2e`.
- `pnpm check` must pass before a merge.

## Decision records

| Record                                         | Decision                                                             |
| ---------------------------------------------- | -------------------------------------------------------------------- |
| [ADR 1](ADR/0001-state-engine-independence.md) | The State Engine is independent, and the SDK owns the contract       |
| [ADR 2](ADR/0002-determinism.md)               | Games are deterministic                                              |
| [ADR 3](ADR/0003-renderer-boundary.md)         | Replaced by ADR 8                                                    |
| [ADR 4](ADR/0004-player-privacy.md)            | Everything a player receives is filtered for that player             |
| [ADR 5](ADR/0005-game-projects.md)             | A game project is a folder, and git is optional                      |
| [ADR 6](ADR/0006-game-frame.md)                | The Studio runs the game in its own frame                            |
| [ADR 7](ADR/0007-plugins.md)                   | A plugin is a library of game elements that a game lists             |
| [ADR 8](ADR/0008-renderer-owns-experience.md)  | The renderer owns the player's experience                            |
| [ADR 9](ADR/0009-repository-layout.md)         | The folders and names show who owns what                             |
| [ADR 10](ADR/0010-no-scene-toolkit.md)         | Renderers are written by hand, and share code only through libraries |
| [ADR 11](ADR/0011-open-core.md)                | An open core on your own computer, and a closed platform beside it   |
| [ADR 12](ADR/0012-renderer-protocol-2.md)      | Protocol version 2: command IDs, remaining time, pending, snapshots  |
| [ADR 13](ADR/0013-game-bundle.md)              | The game bundle: what `bgs build` writes, and what a host runs       |
| [ADR 14](ADR/0014-sandbox.md)                  | Game bundles run in a sandbox, one step per call, behind providers   |
| [ADR 16](ADR/0016-compatibility.md)            | Compatibility of the contracts between repositories                  |
| [ADR 21](ADR/0021-match-reports.md)            | One report for each match, real or simulated                         |
| [ADR 23](ADR/0023-game-folder.md)              | The parts of a game have standard places, and one checker finds them |

To change a decision, add a new record that replaces the old one. The project owner approves a record by merging its pull request.
