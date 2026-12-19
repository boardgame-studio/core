# Architecture

Boardgame Studio lets a developer write a board game's rules once and then run them in tests, simulations, a local browser, and a hosted match.

This page is the entry point. The [decision records](#decision-records) explain the reasons behind it. When this page or a decision record disagrees with the [development plan](../board-game-platform-development-plan.md), the plan is out of date.

To write a game, read the [Game SDK guide](GAME_SDK.md). To draw a game, or to write a renderer, read the [presentation guide](PRESENTATION_CONTRACT.md). To share parts between games, read the [plugin guide](PLUGINS.md). The [accessibility guide](ACCESSIBILITY.md) describes keyboard control and screen readers. The [performance guide](PERFORMANCE.md) contains the budget of the renderer. The [SDK review](SDK_REVIEW.md) lists what the reference games taught us.

Most packages named here do not exist yet. They are added when a task needs them.

## Scope

| Supported first                                                  | Deferred                             |
| ---------------------------------------------------------------- | ------------------------------------ |
| Turn-based strategy, card, grid, hex, and worker placement games | Real-time action games               |
| Hidden information and randomness                                | Complex physics                      |
| Local play, simulations, and hosted matches for trusted games    | General-purpose 3D                   |
|                                                                  | Spectators                           |
|                                                                  | Running untrusted games in a sandbox |

The reference games are Tic-tac-toe, Oware, Hearts, Ne ljuti se čoveče, Tablić, and Gem Rivals.

## How a move travels

> [!NOTE]
> [ADR 8](ADR/0008-renderer-owns-experience.md) changes this boundary during M3.4. The section [The new boundary](#the-new-boundary) shows where it goes. The rest of this page describes the code as it is now.

```mermaid
flowchart LR
    RENDERER[Renderer] -- intent --> ADAPTER[Game's presentation adapter]
    ADAPTER -- command --> RUNTIME[Runtime]
    RUNTIME -- command --> ENGINE[State Engine]
    ENGINE -- calls --> RULES[Game rules]
    ENGINE -- state and events --> RUNTIME
    RUNTIME -- player view and player events --> ADAPTER
    ADAPTER -- presentation model --> RENDERER
```

1. The renderer reports an intent, such as "node `card-7` was activated".
2. The game's adapter turns it into a command, or updates a choice in progress.
3. The runtime gives the command to the engine, together with the player's identity.
4. The engine runs the game's rules, which return a new state and events, or a rule error.
5. The rules filter the state and the events for each player.
6. The adapter builds a new presentation model, and the renderer draws it.

In a hosted match, steps 3 to 5 run on the server. In a local match, they run in the browser.

## The new boundary

A renderer receives what one player may know, and sends commands. It decides everything else: the look, the gestures, the layout, and the choice in progress.

```mermaid
flowchart LR
    RENDERER[Renderer] -- command --> HOST[Host]
    HOST -- command --> ENGINE[State Engine]
    ENGINE -- calls --> RULES[Game core]
    ENGINE -- state and events --> HOST
    HOST -- "update: player view, actions, player events" --> RENDERER
    RENDERER -- shown --> HOST
```

1. A renderer sends a command of the game, such as `{ type: 'PLAY', card: 'escort', front: 'sky' }`. How the player chose it, with a click, a drag, or a key, is the renderer's choice.
2. The host gives the command to the engine, together with the player's identity.
3. The engine runs the rules, which return a new state and events, or a rule error.
4. The host sends each renderer an update with the player's view, actions, and events.
5. The renderer shows the change, and reports when it is shown.

A renderer can be a page in the browser, a 3D scene, or a program in a terminal. Each is its own package. The scene contract and the Pixi renderer stay as a toolkit that a browser renderer may use.

## Four kinds of state

| State                   | Owner                       | Contents                                         | Hidden information     |
| ----------------------- | --------------------------- | ------------------------------------------------ | ---------------------- |
| Game State              | State Engine                | Everything the rules need                        | Yes                    |
| Player View             | Game rules, for one player  | What that player may know                        | Only what they may see |
| Presentation Model      | Game's presentation adapter | What to show: boards, cards, panels, and actions | Only what they may see |
| Renderer internal state | Renderer                    | Textures, camera, hover, and animation progress  | No                     |

Example from Hearts:

- **Game State** holds all four hands.
- **Ana's Player View** holds Ana's cards and the number of cards in the other hands.
- **Ana's Presentation Model** holds 13 face-up card nodes and three stacks of face-down cards.
- **Renderer internal state** holds how far a card has moved in its animation.

A choice in progress, such as three marked cards, is called interaction state. The runtime stores it, and the adapter changes it. It is not part of the Game State.

## Packages

An arrow means "may import". The diagram leaves out direct imports of `sdk` by the runtimes.

```mermaid
flowchart BT
    SDK[sdk]
    CONTRACT[scene-contract]
    ENGINE[core-engine] --> SDK
    RULES[Game: rules] --> SDK
    PSDK[scene-sdk] --> SDK
    PSDK --> CONTRACT
    PIXI[scene-pixi] --> CONTRACT
    RKIT[renderer-testkit] --> CONTRACT
    ADAPTER[Game: presentation] --> RULES
    ADAPTER --> PSDK
    ADAPTER --> CONTRACT
    RULES --> PRULES[Plugin: rules]
    ADAPTER --> PVIEW[Plugin: presentation]
    HEADLESS[runtime-headless] --> ENGINE
    LOCAL[runtime-local] --> ENGINE
    LOCAL --> PSDK
    LOCAL --> CONTRACT
    GAMEPAGE[Game page] --> LOCAL
    GAMEPAGE --> PIXI
    STUDIO[apps/studio] -. messages .-> GAMEPAGE
    CLI[studio-cli] -->|contains the build of| GAMEPAGE
    CLI -->|contains the build of| STUDIO
    CLI --> SDK
```

These rules always hold:

- The engine, the SDK, and game rules work without a browser, Node.js, React, or a renderer.
- A renderer never sees game state, player views, commands, or game types.
- Only a game's adapter turns intents into commands. React never interprets a command.
- The engine does not know about runtimes, and no platform package knows a specific game or plugin.

The exact list is in [`tooling/boundaries/layers.js`](../tooling/boundaries/layers.js). CI fails on a forbidden import, a circular import, or a package that is missing from the list.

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

To change a decision, add a new record that replaces the old one. The project owner approves a record by merging its pull request.
