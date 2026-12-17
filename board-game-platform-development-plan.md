# Board Game Development Platform
## Architecture, Technical Stack & Development Roadmap

**Document type:** Product and engineering plan  
**Status:** Proposed architecture  
**Primary implementation language:** TypeScript  
**Initial target:** Browser-based development and playtesting  
**Execution targets:** Browser, headless Node.js, and hosted multiplayer  

---

## 1. Executive Summary

The goal is to build an open-source, TypeScript-first platform for developing, prototyping, simulating, playtesting, and hosting digital board games.

The platform should let a developer implement a game's rules once and then use that implementation in several environments:

- Headless execution for automated tests and large-scale simulations.
- Local browser play with an interactive game renderer.
- Hosted multiplayer with a server-authoritative game session.
- Automated playtesting using rule-based or AI player agents.
- Later, AI-assisted design iteration, where an agent can inspect a game, propose code changes, run experiments, and preserve each design iteration.

The central architectural principle is **strict separation between game state and rendering**. The renderer must never import or receive the authoritative `GameState`. It receives a renderer-neutral `PresentationModel` and returns generic interaction intents. A game-specific presentation adapter translates between the game's player-visible view, the presentation model, and game commands.

React is the application shell. It owns application-level navigation and lifecycle actions such as selecting a project, starting a game, joining a session, and leaving a game. Once a game is running, the Game Experience Renderer owns the complete in-game experience: board, cards, player panels, HUD, game menus, selection, drag-and-drop, and all gameplay interactions.

The project should be built incrementally. The first milestone is not multiplayer or AI. It is a reliable headless engine with a small SDK and reference games. Rendering, simulation, hosting, and AI should be layered on after the core contracts are stable.

### Product positioning

The platform is not primarily another destination for playing an existing catalogue of board games. It is development infrastructure for people who create board games.

**Build. Simulate. Playtest. Iterate. Host.**

### Primary users

1. **Board game developers** – implement game rules and create playable digital prototypes.
2. **Board game designers** – experiment with mechanics, analyse balance, and preserve design history.
3. **Playtest groups** – join private prototypes and provide feedback.
4. **Platform operators** – optionally host games and simulation workloads as a managed service.

---

## 2. Product Principles

These principles should guide implementation and code review.

### 2.1 Game logic is independent

- The State Engine must not depend on React, PixiJS, Three.js, DOM APIs, or browser APIs.
- Game rules must be executable in Node.js without a browser or renderer.
- A game definition must not contain renderer objects, screen coordinates, animation instructions, or UI framework components.
- A game must be able to run headlessly.

### 2.2 Renderer is replaceable

- The renderer consumes only the Presentation Contract.
- The renderer does not import `GameState`, `GameCommand`, or game-specific domain types.
- The renderer returns generic `InteractionIntent` objects, not game commands.
- PixiJS is the first renderer, not a foundational dependency of the platform.
- Alternative renderers may include Three.js, SVG, Canvas, or a custom renderer.

### 2.3 React owns the application, not the game

React owns the surrounding application experience:

- Project and game catalogue.
- Authentication and account views.
- Creating, starting, joining, and leaving sessions.
- Application settings and navigation.
- The container in which the game renderer is mounted.

The Game Experience Renderer owns the in-game interface and all gameplay interactions:

- Board and game objects.
- Player areas, card hands, resources, and HUD.
- In-game menus and action choices.
- Selection, hover, drag-and-drop, and target selection.
- Game-specific confirmation dialogs and visual feedback.

A UI element belongs to React or the renderer based on whether it is part of the application lifecycle or part of the active game—not based on whether it looks like a button, panel, or modal.

### 2.4 Server is authoritative in hosted multiplayer

- The server owns the complete authoritative game state.
- Each client receives only the player-specific projection it is permitted to see.
- Hidden information must be filtered on the server before serialization and transmission.
- Client prediction is optional and must never be treated as authoritative.

### 2.5 Determinism is a core capability

For the same initial state, game version, random seed, and ordered command sequence, the core should produce the same result.

- Randomness is injected through a seeded RNG API.
- Game rules do not call `Math.random()` directly.
- Game rules do not depend on `Date.now()`, network requests, or environment-specific state.
- Time-dependent mechanics receive explicit time inputs or scheduled commands.
- Accepted commands and their outcomes can be reproduced in tests and replays.

### 2.6 Prefer small, composable primitives

The framework should provide reusable primitives for boards, cards, resources, phases, actions, and scoring. It should not force every game into one universal board model or require every game to use every framework subsystem.

---

## 3. High-Level Architecture

```mermaid
flowchart TB
    subgraph APP[APPLICATION LAYER]
        REACT[React Application Shell]
        CTRL[Application Controller]
    end

    subgraph EXEC[EXECUTION LAYER]
        LOCAL[Local Browser Runtime]
        REMOTE[Remote Client Runtime]
        HOST[Node.js Host Runtime]
    end

    subgraph CORE[STATE ENGINE - NO RENDERING]
        SESSION[Game Session]
        VALIDATOR[Command Validation]
        TRANSITION[State Transition Engine]
        HISTORY[Command / Event History]
        RNG[Seeded RNG]
    end

    subgraph GAME[GAME DEFINITION]
        RULES[Game Rules]
        SETUP[Game Setup]
        PHASES[Turn and Phase Logic]
        PROJECTION[Player View Projection]
    end

    subgraph PRESENTATION[PRESENTATION SYSTEM]
        ADAPTER[Game-specific Presentation Adapter]
        MODEL[Renderer-neutral Presentation Model]
    end

    subgraph RENDERER[GAME EXPERIENCE RENDERER]
        PIXI[PixiJS Renderer]
        THREE[Optional Three.js Renderer]
        OTHER[Future Renderer]
    end

    REACT --> CTRL
    CTRL --> LOCAL
    CTRL --> REMOTE
    CTRL --> HOST

    LOCAL --> SESSION
    HOST --> SESSION
    REMOTE --> SESSION

    SESSION --> VALIDATOR
    VALIDATOR --> TRANSITION
    TRANSITION --> RULES
    TRANSITION --> PHASES
    TRANSITION --> RNG
    TRANSITION --> HISTORY
    SETUP --> SESSION

    SESSION --> PROJECTION
    PROJECTION --> ADAPTER
    HISTORY --> ADAPTER
    ADAPTER --> MODEL

    MODEL --> PIXI
    MODEL --> THREE
    MODEL --> OTHER

    PIXI --> ADAPTER
    THREE --> ADAPTER
    OTHER --> ADAPTER
```

The diagram shows logical boundaries. In a hosted multiplayer session, the server runs the authoritative State Engine. The browser runs a client runtime and a player-specific replica. In local mode, the browser may run the game session itself.

### 3.1 The three distinct state models

Keep these models separate:

| Model | Owner | Purpose | May contain hidden game information? |
|---|---|---|---|
| `GameState` | State Engine / server | Complete authoritative rules state | Yes |
| `PlayerView` / client replica | Server projection / client runtime | Information visible to one player | Only information that player is allowed to see |
| `PresentationModel` | Presentation adapter / client | Complete description of the current in-game presentation | No authoritative hidden information; only what is needed to render the current player's experience |
| Renderer internal state | Renderer | Textures, scene graph, DOM overlays, camera, animation progress, caches | No |

Do not serialize a full `GameState` to a browser and rely on the renderer to hide information. Anything delivered to a browser should be treated as inspectable by the user.

---

## 4. Core System Boundaries

### 4.1 Game Definition

A game is a TypeScript module that implements a standard contract. The SDK should make common tasks easy while allowing a game to implement custom mechanics.

A proposed initial interface:

```ts
export interface GameDefinition<State, Command, Event, PlayerView> {
  id: string;
  version: number;

  setup(context: SetupContext): State;

  transition(
    state: State,
    command: Command,
    context: CommandContext
  ): TransitionResult<State, Event> | RuleError;

  getPlayerView(state: State, playerId: string): PlayerView;

  getAvailableActions?(
    state: State,
    playerId: string
  ): AvailableAction[];

  getGameResult(state: State): GameResult | null;
}

export interface TransitionResult<State, Event> {
  nextState: State;
  events: Event[];
}
```

The interface is an initial contract, not a requirement to make every game implement a complex generic turn system. The SDK should provide optional helpers for turns, phases, decks, hands, boards, resources, scoring, and common action patterns.

**Important design rules:**

- `transition` is deterministic and should be a pure state transition where practical.
- The authenticated player identity comes from the runtime/session context, not from an untrusted client command payload.
- The game can reject an illegal command with a structured error.
- Domain events describe what happened in the game. They must not contain renderer instructions.
- `getPlayerView` is the privacy boundary for hosted multiplayer.
- Game-specific types remain in the game package; generic engine packages should not import them.

### 4.2 State Engine

Responsibilities:

- Create and manage game sessions.
- Process commands in a deterministic order.
- Validate command permissions and game rules.
- Apply state transitions.
- Generate domain events.
- Maintain revisions and command history.
- Provide snapshots and replay support.
- Manage seeded random number generation.
- Calculate game completion and results.

Do not overbuild a full CQRS/event-sourcing platform at the start. A command log, deterministic transitions, event output, and versioned snapshots are sufficient for the first implementation. More sophisticated persistence can be added when requirements justify it.

### 4.3 Runtime Layer

Provide separate runtime adapters over the same game definition and core:

| Runtime | Responsibility |
|---|---|
| `LocalRuntime` | Runs a game locally in the browser or Node.js |
| `HeadlessRuntime` | Runs games without a renderer for tests and simulations |
| `RemoteClientRuntime` | Sends commands to a hosted session and maintains a player replica |
| `HostRuntime` | Runs the authoritative session in Node.js |

A game definition should not need to know which runtime is executing it.

### 4.4 Presentation System

This system translates a player-visible game view into a renderer-neutral presentation model.

It contains two parts:

1. **Presentation Contract** – generic types consumed by renderer implementations.
2. **Game-specific Presentation Adapter** – maps a particular game's view and domain events into the generic contract.

The renderer must not receive `GameState` or game-specific domain models. It receives a `PresentationModel`, renders it, and returns generic interaction intents.

### 4.5 Game Experience Renderer

The renderer owns the full active-game experience. For the first release, this is a PixiJS-based implementation.

It may internally combine technologies where appropriate—for example, PixiJS for the board and DOM overlays for text selection or accessibility—but those implementation details remain inside the renderer package. React does not own individual gameplay panels or gameplay interactions.

### 4.6 React Application Shell

React is responsible for application-level lifecycle and navigation. It mounts and unmounts the renderer and invokes application commands such as:

- `createGameSession`
- `startGame`
- `joinGame`
- `leaveGame`
- `selectProject`
- `openGameStudio`

React should not interpret `PLACE_WORKER`, `PLAY_CARD`, `SELECT_TERRITORY`, or other game-specific commands.

---

## 5. Presentation Model Design

The Presentation Model is **not** a copy of the game state and **not** the PixiJS scene graph. It is a renderer-neutral description of what the current player should see and interact with.

### 5.1 Main presentation areas

The initial contract should support two coordinate/layout areas:

- **World space:** board, pieces, tokens, world objects, world effects, and camera.
- **Screen space:** HUD, player areas, hands, card panels, game menus, action controls, and notifications.

```mermaid
flowchart TB
    ROOT[GamePresentationModel]
    ROOT --> WORLD[World Space]
    ROOT --> SCREEN[Screen Space]
    WORLD --> BOARD[Board / Terrain]
    WORLD --> OBJECTS[Pieces / Tokens / Objects]
    WORLD --> CAMERA[Camera]
    WORLD --> WFX[World Effects]
    SCREEN --> HUD[HUD]
    SCREEN --> PLAYERS[Player Panels]
    SCREEN --> HAND[Player Hand]
    SCREEN --> MENUS[Gameplay UI]
    SCREEN --> NOTIFY[Notifications]
```

The Presentation Contract should start with a small set of generic primitives, for example:

- Container / group
- Sprite or image
- Shape
- Text
- Button or action control
- Card-like visual component
- Layout container (horizontal, vertical, absolute)
- Interaction metadata

Avoid creating a generic UI framework with hundreds of components before implementing real games. Add primitives when at least one real game demonstrates the need.

### 5.2 Example contract

```ts
export interface GamePresentationModel {
  version: number;
  revision: number;
  world: {
    camera?: CameraModel;
    nodes: WorldNode[];
  };
  screen: {
    children: ScreenNode[];
  };
}

export interface InteractionBinding {
  enabled: boolean;
  actions: Array<"activate" | "select" | "drag">;
  interactionId: string;
}

export interface InteractionIntent {
  type: "activate" | "select" | "drag-end";
  nodeId: string;
  interactionId?: string;
  position?: { x: number; y: number };
}
```

The renderer returns `nodeId` or a generic `interactionId`. It does not return a game command. The game-specific adapter maps the intent to the appropriate command using the current player view and current game context.

### 5.3 Presentation adapter interface

```ts
export interface GamePresentationAdapter<View, DomainEvent, Command> {
  buildModel(view: View): GamePresentationModel;

  mapIntent(
    intent: InteractionIntent,
    view: View
  ): Command | null;

  mapEvents(
    events: DomainEvent[],
    previousModel: GamePresentationModel,
    nextModel: GamePresentationModel
  ): PresentationEffect[];
}
```

The adapter may cache derived presentation data, but it does not own authoritative game state.

### 5.4 Renderer interface

```ts
export interface GameRenderer {
  mount(target: HTMLElement): Promise<void>;

  render(model: GamePresentationModel): void;

  play(effects: PresentationEffect[]): Promise<void>;

  onIntent(
    callback: (intent: InteractionIntent) => void
  ): () => void;

  resize(width: number, height: number): void;

  destroy(): Promise<void>;
}
```

The renderer can use an internal reconciler and visual cache to update only changed objects. The Presentation Model is the desired visual state; the renderer's internal scene graph is an implementation detail.

### 5.5 Layouts and coordinates

Game rules should store logical coordinates, not pixel coordinates.

Provide layout adapters such as:

- `SquareGridLayout`
- `HexGridLayout`
- `IsometricGridLayout`
- `GraphLayout`
- `FreeformLayout`

A layout translates logical board coordinates into presentation/world coordinates. It also provides hit-testing support to translate pointer positions back into logical coordinates where needed.

### 5.6 Events and effects

Keep three concepts separate:

| Concept | Meaning |
|---|---|
| Domain Event | A rules-level fact, e.g. `WORKER_PLACED` |
| Presentation Model | The desired visual state after the change |
| Presentation Effect | An optional visual transition, e.g. move, fade, highlight |

A renderer must be able to render the latest model without playing an animation. This is important for reconnects, replays, reduced-motion settings, and fast-forwarding.

---

## 6. Multiplayer and Client State Replication

### 6.1 Recommended model

Use **server-authoritative state + player-specific client replica + local presentation state**.

The server stores the complete authoritative `GameState`, including hidden cards, secret objectives, deck order, and internal random state. Each client receives only its own `PlayerView` projection.

```mermaid
flowchart TB
    subgraph SERVER[SERVER - AUTHORITATIVE]
        STATE[Complete GameState]
        VALIDATE[Command Validation]
        PROJECT[Player View Projection]
        REV[Revision Manager]
        STATE --> PROJECT
        VALIDATE --> STATE
        STATE --> REV
    end

    subgraph NETWORK[NETWORK]
        PROTOCOL[Snapshots / Patches / Events]
        COMMANDS[Command Messages]
    end

    subgraph CLIENT[CLIENT - ONE PLAYER]
        REPLICA[Player State Replica]
        PENDING[Pending Commands]
        PRESENT[Presentation Adapter]
        MODEL[Presentation Model]
        RENDERER[Game Experience Renderer]
        REPLICA --> PRESENT
        PENDING --> PRESENT
        PRESENT --> MODEL
        MODEL --> RENDERER
        RENDERER --> PENDING
    end

    PROJECT --> PROTOCOL
    REV --> PROTOCOL
    PROTOCOL --> REPLICA
    PENDING --> COMMANDS
    COMMANDS --> VALIDATE
```

### 6.2 Why not send the full state to every client?

Anything delivered to a browser can be inspected. Hiding an opponent's cards in the renderer is not a security boundary. The server must filter private information before serialization and transmission.

For games with fully public information, a player's view may happen to contain the complete public board state. This is safe because it is public—not because the client needs hidden server state.

### 6.3 Client replica

```ts
export interface PlayerStateReplica<View> {
  revision: number;
  view: View;
  lastConfirmedCommandId?: string;
}
```

The replica is the last server-confirmed view for that player. It is not authoritative. The client may derive additional local presentation data from it, but should not silently mutate the confirmed replica as if a command had been accepted.

### 6.4 Pending commands and optimistic presentation

For responsive interactions, the client can show immediate visual feedback while a command is pending.

```ts
export interface PendingCommand<Command> {
  id: string;
  baseRevision: number;
  command: Command;
  status: "pending" | "confirmed" | "rejected";
}
```

The preferred first implementation is **optimistic presentation**, not unrestricted optimistic game-state mutation:

1. User performs an interaction.
2. Renderer emits an `InteractionIntent`.
3. Adapter maps it to a game command.
4. Client shows a temporary visual effect (for example, animate a piece towards a target).
5. Runtime sends the command to the server.
6. Server validates and processes the command.
7. Client receives an accepted/rejected response and a new view revision.
8. Presentation reconciles to the confirmed view; rejected actions are visually reverted.

For games where a result can be predicted safely from the player's own view, add optional game-specific prediction later. Do not predict hidden information or RNG results that are unknown to the client.

### 6.5 Network protocol

Start with:

- Initial player-view snapshot.
- Command submission with unique `commandId` and `expectedRevision`.
- Accepted/rejected response.
- Player-specific state patch or replacement view.
- Public domain events and player-private events.
- Reconnect snapshot.

Use explicit patch operations rather than relying on `Partial<T>` as a long-term wire protocol. Add idempotency handling for duplicate command submissions. Authenticate the player from the server session; do not trust a `playerId` supplied in the message body.

For the first hosted implementation, process commands sequentially per game session. Introduce more complex concurrency or distributed coordination only when scale requires it.

### 6.6 Multiplayer technology

- WebSocket transport as the conceptual baseline.
- Node.js host runtime.
- Colyseus may be used as an optional room, matchmaking, and synchronization adapter.
- Keep Colyseus outside the State Engine and Game SDK.
- PostgreSQL for persistent metadata, users, sessions, and game records.
- S3-compatible object storage for assets and larger replay/snapshot artifacts.
- Redis is optional; do not add it until deployment or horizontal scaling requires it.

---

## 7. Game Studio and Developer Experience

The Studio is a developer-facing application, not part of the game runtime.

### Initial Studio capabilities

| Tool | Purpose |
|---|---|
| Game Preview | Run the selected game through the renderer |
| State Inspector | Inspect complete state in local development or authorized debug mode |
| Player View Inspector | Inspect the exact view a selected player receives |
| Command Inspector | Submit commands and inspect validation errors |
| Event Timeline | Inspect domain events in order |
| Replay Viewer | Replay a recorded command sequence |
| Asset Browser | Browse and validate game assets |
| Test Runner | Run unit and integration tests |
| Simulation Runner | Run headless matches |

The complete authoritative state may be shown in a developer-only local inspector. In hosted production sessions, debug access must be explicitly authorized and audited. Do not expose it to ordinary players.

### Developer workflow

1. Create a game project from the SDK template.
2. Implement setup, state, commands, transitions, and result calculation.
3. Run headless unit tests.
4. Run a local match.
5. Implement a presentation adapter.
6. Select a renderer and preview the game.
7. Inspect commands, events, and state.
8. Run simulations and compare metrics.
9. Optionally publish a private hosted playtest.

---

## 8. AI-Assisted Game Design Roadmap

AI-assisted design is a strategic stretch goal and a major potential differentiator. It should be designed for from the beginning but implemented after the SDK, test infrastructure, simulation analytics, and versioning foundations exist.

### 8.1 Separate AI roles

Keep two AI roles distinct:

**AI Design Agent**
- Reads game source and structured game metadata.
- Understands the rules and current design objective.
- Analyses simulation results.
- Proposes and optionally implements code changes.
- Creates design iterations and explains diffs.

**AI Player Agent**
- Plays a game by observing a permitted `PlayerView` and available actions.
- Returns a legal or proposed game command.
- Can be random, heuristic, strategic, or LLM-based.
- Does not change the game definition.

Do not give a normal Player Agent access to hidden information that a human player would not have.

### 8.2 AI development stages

#### AI Phase A – Design Advisor (read-only)

The agent can:
- Explain game rules and source structure.
- Inspect structured game metadata.
- Read test and simulation results.
- Identify suspicious balance patterns.
- Suggest experiments and possible rule changes.

It cannot modify source code.

**Prerequisites:** Game SDK metadata, test runner, simulation analytics, and versioned game projects.

#### AI Phase B – Design Agent (controlled code changes)

The agent can:
- Create an isolated working branch or workspace.
- Propose a code diff.
- Run formatting, type checks, and tests.
- Run headless simulations.
- Summarise results and limitations.
- Ask the designer to accept or reject the iteration.

It must not silently modify the accepted/main design version.

#### AI Phase C – Design Experiments and Co-Designer

The agent can create multiple competing variants for a defined objective, run controlled simulations, compare the variants, and recommend the next experiment.

Example objective:

> Reduce first-player advantage while preserving strategic depth and keeping average match duration between 30 and 45 minutes.

The designer defines objectives, constraints, and mechanics that must not change. The agent proposes experiments; it does not decide what makes a game enjoyable.

### 8.3 AI architecture

```mermaid
flowchart TB
    USER[Designer]
    STUDIO[Game Studio]
    AGENT[AI Design Agent]
    CONTEXT[Game Context Builder]
    REPO[Game Source / Workspace]
    TOOLS[Allowlisted Agent Tools]
    SANDBOX[Isolated Sandbox]
    TESTS[Typecheck and Tests]
    SIM[Headless Simulator]
    ANALYTICS[Simulation Analytics]
    VERSIONS[Design Version Manager]

    USER --> STUDIO
    STUDIO <--> AGENT
    AGENT --> CONTEXT
    CONTEXT --> REPO
    CONTEXT --> VERSIONS
    AGENT --> TOOLS
    TOOLS --> SANDBOX
    SANDBOX --> REPO
    SANDBOX --> TESTS
    SANDBOX --> SIM
    SIM --> ANALYTICS
    ANALYTICS --> AGENT
    AGENT --> VERSIONS
    VERSIONS --> STUDIO
```

### 8.4 Design iteration record

Each iteration should preserve:

- Iteration ID and parent version.
- Design objective and user prompt.
- Agent/provider/model metadata where applicable.
- Code diff and changed files.
- Test results.
- Simulation configuration, seed policy, and agent profiles.
- Metrics and comparison with baseline.
- Designer notes and decision.
- Status: `proposed`, `running`, `tested`, `accepted`, `rejected`, or `archived`.

A design iteration is more than a Git commit: it links a code version to the intent, experiment setup, and observed outcomes.

### 8.5 AI safety and isolation

- Execute generated or modified game code in an isolated sandbox.
- Apply CPU, memory, wall-clock, and output limits.
- Do not provide production secrets to the agent or sandbox.
- Disable outbound network access by default.
- Expose only explicit, allowlisted tools.
- Require designer approval before promoting an iteration to the accepted branch.
- Record tool calls, file changes, test results, and approvals.
- Treat imported game projects as untrusted code.

### 8.6 AI and simulation limitations

Simulation results are evidence, not proof of good design. Results depend on the quality and diversity of player agents, the number of matches, seeds, and assumptions in the metrics. Random agents alone cannot assess strategic balance. Include human playtesting and multiple agent styles in the evaluation process.

---

## 9. Proposed Repository Structure

Start with a pnpm monorepo. Packages can initially live in one repository without each being independently published to npm. Establish dependency boundaries from the beginning; split and publish packages as the API stabilises.

```text
board-game-platform/
|
+-- apps/
|   +-- studio/                 # React application shell and developer tools
|   +-- host/                   # Node.js hosted-session service
|   +-- docs/                   # Documentation site (optional early on)
|
+-- packages/
|   +-- game-sdk/               # defineGame, types, helpers, templates
|   +-- state-engine/           # sessions, commands, transitions, RNG, history
|   +-- runtime-local/          # local browser/Node runtime
|   +-- runtime-headless/       # headless execution and simulation interface
|   +-- runtime-client/         # hosted client runtime and replica
|   +-- runtime-server/         # authoritative host runtime
|   +-- presentation-contract/  # renderer-neutral model, effects, intents
|   +-- presentation-sdk/       # adapter helpers and board layouts
|   +-- renderer-pixi/          # first Game Experience Renderer
|   +-- renderer-three/         # optional later renderer
|   +-- ui-react/               # optional app-level reusable components
|   +-- network-protocol/       # message schemas, patches, snapshots
|   +-- host-colyseus/          # optional Colyseus integration
|   +-- testkit/                # test matches, assertions, fixtures
|   +-- simulation/             # batch runner and agent orchestration
|   +-- analytics/              # metrics and experiment comparisons
|   +-- design-versioning/      # iterations, branches, diffs, experiment records
|   +-- ai-design/              # later AI design advisor and agent
|   +-- ai-player-agents/        # player agent interfaces and implementations
|   +-- game-examples/          # reference games
|
+-- tooling/
|   +-- eslint/
|   +-- typescript/
|   +-- scripts/
|
+-- docs/
    +-- ARCHITECTURE.md
    +-- ADR/
    +-- GAME_SDK.md
    +-- PRESENTATION_CONTRACT.md
    +-- MULTIPLAYER.md
```

### Dependency rules

```mermaid
flowchart TB
    SDK[Game SDK]
    CORE[State Engine]
    GAME[Game Definition]
    CONTRACT[Presentation Contract]
    ADAPTER[Game Presentation Adapter]
    LOCAL[Local / Headless Runtime]
    SERVER[Server Runtime]
    CLIENT[Client Runtime]
    PIXI[PixiJS Renderer]
    THREE[Three.js Renderer]
    STUDIO[Studio]

    GAME --> SDK
    SDK --> CORE
    LOCAL --> CORE
    SERVER --> CORE
    CLIENT --> CONTRACT
    ADAPTER --> CONTRACT
    ADAPTER --> GAME
    PIXI --> CONTRACT
    THREE --> CONTRACT
    STUDIO --> CLIENT
    STUDIO --> ADAPTER
    STUDIO --> PIXI
```

The diagram is conceptual; actual package direction should be enforced using dependency checks.

**Hard rules:**

- `state-engine` must not import `renderer-pixi`, `renderer-three`, React, or browser APIs.
- Renderer packages must not import `GameState` or game-specific domain packages.
- `presentation-contract` must not import game-specific models.
- Game rules must not depend on the renderer or the Studio.
- React must not interpret game commands.
- Only the game-specific presentation adapter translates intents into game commands.
- Runtime implementations may depend on the State Engine; the State Engine must not depend on runtimes.

---

## 10. Technology Stack

The stack below is a recommended starting point. Pin supported versions when implementation begins and review upgrades deliberately. The architecture should not depend on minor-version-specific behaviour where avoidable.

| Area | Recommended technology | Role / rationale |
|---|---|---|
| Language | TypeScript | Shared language for game code, browser, server, and SDK |
| Runtime | Node.js LTS | Server, headless execution, build tools |
| Package manager | pnpm | Workspaces and dependency management |
| Monorepo orchestration | Turborepo (optional initially) | Task graph, caching, coordinated builds |
| Build tool | Vite | Browser development and bundling |
| Core | Plain TypeScript | No rendering or UI runtime dependency |
| Runtime validation | Zod | Validate network messages, configs, save data, and external inputs |
| Testing | Vitest | Unit and integration testing |
| Property testing | fast-check | Invariants and generated command sequences |
| Browser testing | Playwright | Studio and renderer end-to-end testing |
| 2D renderer | PixiJS | First Game Experience Renderer |
| 3D renderer | Three.js (later) | Optional fixed-camera 3D renderer |
| Application UI | React | Studio and application shell |
| UI state | React state or Zustand | Application-only state, not authoritative game state |
| Transport | WebSocket | Hosted multiplayer communication |
| Multiplayer adapter | Colyseus (optional) | Rooms, matchmaking, and state synchronization |
| Database | PostgreSQL | Users, projects, session metadata, iteration records |
| Object storage | S3-compatible storage | Assets, exports, replay files, larger snapshots |
| Cache / coordination | Redis (when needed) | Optional scaling and cross-process coordination |
| AI integration | Provider-neutral model/tool adapter | Avoid coupling the product to one model vendor |
| Code isolation | Container or stronger sandbox | Execute untrusted game and agent-modified code safely |

### Stack rules

- Do not add a physics engine for the initial target. Most turn-based board games do not need continuous physics simulation.
- Do not introduce ECS as a default. Ordinary typed state, entities, commands, and events are likely more suitable.
- Do not introduce Redis, GraphQL, or a complex distributed architecture before there is a measured need.
- Use Zustand only for application UI state if useful. It is not the State Engine.
- Do not make `@pixi/react` mandatory. A renderer adapter using PixiJS directly preserves the renderer boundary.
- Keep Colyseus optional and outside the State Engine.

---

## 11. Development Roadmap and Sequence

The phases are ordered by dependency, not calendar estimate. Actual duration depends on team size, scope, and implementation experience. Do not start a later phase merely because a date has arrived; start it when the previous phase's exit criteria are met.

## Phase 0 – Product Scope and Architecture Decisions

**Objective:** Agree on the first supported game scope, core contracts, dependency rules, and project conventions before building the engine.

### Work items

1. Define the first target game categories: turn-based strategy, card games, grid games, hex games, and worker placement.
2. Explicitly defer real-time action games, complex physics, and general-purpose 3D.
3. Define the first Game Definition contract.
4. Write architecture decision records for state, determinism, presentation, renderer boundaries, and multiplayer authority.
5. Define package naming, error conventions, versioning, and test standards.
6. Choose the initial open-source license and contribution policy.

### Tech stack

- TypeScript.
- Node.js LTS.
- pnpm workspaces.
- TypeScript project references or a consistent package build strategy.
- ESLint and Prettier.
- Mermaid for architecture diagrams.

### Deliverables

- Initial `ARCHITECTURE.md`.
- ADRs for core architectural decisions.
- Monorepo skeleton.
- CI workflow for lint, type-check, and test.
- Game SDK interface draft.

### Exit criteria

- State Engine and renderer dependency boundaries are documented.
- The team can explain the difference between Game State, Player View, Presentation Model, and renderer internal state.
- A minimal package can be built and tested in CI.

---

## Phase 1 – Game SDK and Core Contracts

**Objective:** Make it easy for a developer to define a game without depending on rendering or hosting.

### Work items

1. Define `GameDefinition` and lifecycle types.
2. Define state, command, event, result, and structured rule error contracts.
3. Define setup and command contexts.
4. Define seeded RNG interface and deterministic random helpers.
5. Define player identity and permission context.
6. Add game metadata: ID, version, player range, description, capabilities, and optional game tags.
7. Provide helpers for common patterns, but keep them optional.
8. Create a project template and one minimal reference game.

### Tech stack

- TypeScript.
- Zod for validating external configuration and inputs.
- Vitest for SDK contract tests.
- pnpm workspace packages.

### Deliverables

- `game-sdk` package.
- `GameDefinition` contract.
- Seeded RNG contract.
- Structured error model.
- `tic-tac-toe` or similarly small reference game.
- Example developer project.

### Exit criteria

- A developer can define a small game using the SDK.
- The game can be imported and executed in Node.js.
- The SDK package has no React, PixiJS, DOM, or renderer dependency.

---

## Phase 2 – State Engine and Headless Runtime

**Objective:** Execute games deterministically without any rendering system.

### Work items

1. Implement `GameSession` lifecycle.
2. Implement command submission and validation.
3. Implement state transitions and domain event collection.
4. Implement seeded RNG and ensure random state can be restored.
5. Implement command IDs and per-session revision numbers.
6. Implement command history and versioned snapshots.
7. Implement save/load serialization for supported game state data.
8. Implement game completion and result handling.
9. Keep command processing sequential within an individual game session.
10. Implement a headless runtime API.

### Tech stack

- Plain TypeScript.
- Node.js LTS.
- Vitest.
- Zod at external input and serialization boundaries.
- fast-check for generated command sequences and invariants.

### Deliverables

- `state-engine` package.
- `runtime-headless` package.
- Deterministic session execution.
- Command/event history.
- Snapshot and restore.
- Tests proving repeatability for identical seeds and commands.

### Exit criteria

- The same seed and ordered command sequence produces the same result.
- Illegal commands do not mutate the accepted state.
- The engine runs in Node.js without a browser.
- A recorded match can be replayed and compared to its original final state.

---

## Phase 3 – Test Kit and Reference Games

**Objective:** Prove that the SDK supports different board-game structures, not just one example.

### Work items

Implement reference games in increasing complexity:

1. Tic-tac-toe – basic state, turn order, win conditions.
2. Checkers – movement, captures, multi-step actions, promotion.
3. Nine Men's Morris – graph board, placement and movement phases.
4. Oware – resource distribution, capture and scoring.
5. Hearts – hands, hidden information, trick-taking, player-specific views.
6. Backgammon – dice, random outcomes, movement constraints.

The initial public test suite does not need all six games to be feature-complete. Use them as architectural tests over time.

Build a test kit with:

- Create test match.
- Submit command as a player.
- Assert state and events.
- Simulate until completion with a supplied agent.
- Replay from a seed and command list.
- Assert invariants across generated states.

### Tech stack

- TypeScript.
- Vitest.
- fast-check.
- Node.js headless runtime.
- Optional test fixtures and deterministic agent interfaces.

### Deliverables

- `testkit` package.
- At least three reference games with distinct mechanics.
- Test helpers and example tests.
- CI suite for reference games.

### Exit criteria

- At least one grid game, one graph or resource-distribution game, and one hidden-information game run headlessly.
- The SDK has demonstrated support for multiple phases and player-specific views.
- Tests catch illegal transitions and state invariant violations.

---

## Phase 4 – Presentation Contract and Game Presentation Adapter

**Objective:** Define a stable, renderer-neutral contract for the complete in-game experience.

### Work items

1. Define `GamePresentationModel` with world and screen areas.
2. Define generic scene nodes, layout containers, assets, and interaction metadata.
3. Define `InteractionIntent` and `PresentationEffect`.
4. Define `GamePresentationAdapter` interface.
5. Implement logical-to-world board layouts: square, hex, graph, isometric, and freeform as needed.
6. Define stable node IDs and presentation revisions.
7. Define how the adapter maps game events to presentation effects.
8. Define how the adapter maps renderer intents to game commands.
9. Test that the adapter requires only a `PlayerView`, not the complete `GameState`.

### Tech stack

- TypeScript.
- Plain JSON-compatible contract types.
- Vitest.
- Zod for validating externally loaded presentation data where appropriate.

### Deliverables

- `presentation-contract` package.
- `presentation-sdk` package.
- One game-specific presentation adapter.
- Reference presentation model fixtures.
- `PRESENTATION_CONTRACT.md`.

### Exit criteria

- The contract contains no PixiJS or Three.js types.
- The adapter maps a game view into a complete presentation model.
- Renderer input is expressed as generic interaction intents.
- Presentation tests run without a renderer or browser.

---

## Phase 5 – PixiJS Game Experience Renderer

**Objective:** Render the complete active-game experience using the neutral presentation contract.

### Work items

1. Create PixiJS application lifecycle and canvas mounting.
2. Implement scene reconciliation from Presentation Model to renderer objects.
3. Implement world-space and screen-space layers.
4. Implement asset loading and asset ID resolution.
5. Implement transforms, visibility, layering, and groups.
6. Implement camera pan and zoom.
7. Implement pointer input and hit testing.
8. Emit generic `InteractionIntent` values.
9. Implement presentation effects and animation scheduling.
10. Add resize and responsive layout support.
11. Add keyboard support and accessibility strategy.
12. Add performance instrumentation and clean disposal.

### Tech stack

- PixiJS (current supported major; proposed baseline is v8).
- TypeScript.
- Vite for renderer development.
- Vitest for pure renderer utilities.
- Playwright for browser interaction tests.

### Deliverables

- `renderer-pixi` package.
- PixiJS `SceneReconciler`.
- Asset manager.
- Camera and input controllers.
- Animation/effects manager.
- First interactive reference game.

### Exit criteria

- Renderer can mount, render, update, and destroy cleanly.
- It consumes only the Presentation Contract.
- It does not import `GameState` or game-specific domain packages.
- The same presentation model can be displayed by a simple test renderer or mock renderer.
- A full game can be played locally through the renderer.

---

## Phase 6 – React Application Shell and Game Studio MVP

**Objective:** Provide a usable browser application for creating and running local games.

### Work items

1. Build project selection and game launch flow.
2. Build React application shell and renderer mount lifecycle.
3. Add application-level start, join, and leave actions.
4. Add game project metadata and local configuration.
5. Add Game Preview.
6. Add developer-only State Inspector for local sessions.
7. Add Player View Inspector.
8. Add Command Inspector and event timeline.
9. Add asset/project configuration UI where useful.
10. Ensure in-game interactions remain inside the Game Experience Renderer.

### Tech stack

- React.
- TypeScript.
- Vite.
- React Router or an equivalent lightweight navigation solution.
- Zustand only if application UI state becomes complex; never for authoritative game state.
- PixiJS renderer package.
- Playwright.

### Deliverables

- `apps/studio` initial browser application.
- Local game launch and exit lifecycle.
- Game Preview.
- Basic debugging inspectors.
- Working reference game from project selection through completed match.

### Exit criteria

- A developer can open a game project and play it locally in the Studio.
- React handles app lifecycle but not game-specific interactions.
- The renderer can be mounted/unmounted without leaking resources.
- The local game works without a multiplayer server.

**Milestone: Local Developer Alpha.**

---

## Phase 7 – Simulation Lab and Analytics

**Objective:** Make headless simulation and design analysis a first-class capability.

### Work items

1. Define `PlayerAgent` interface.
2. Implement random and simple heuristic agents.
3. Implement batch simulation runner.
4. Run matches across controlled seed sets.
5. Collect game-level and player-level metrics.
6. Implement baseline-versus-variant comparisons.
7. Record simulation configuration and engine/game versions.
8. Detect invalid games, stalled matches, and unbounded simulations.
9. Add charts and reports in Studio.
10. Keep simulation compute separate from interactive browser rendering.

### Suggested initial metrics

- Win rate by seat/starting position.
- Score distribution.
- Average, median, and percentile match duration.
- Average number of turns/rounds.
- Action and resource usage frequency.
- Invalid action frequency for agents.
- Game completion and stalemate rates.

### Tech stack

- Node.js headless runtime.
- TypeScript Player Agent API.
- Worker Threads or child processes for local parallel simulation when needed.
- Vitest and fast-check.
- PostgreSQL later for persisted hosted experiments; local files/SQLite may suffice for early local prototypes.
- React charts using a lightweight chart library selected during implementation.

### Deliverables

- `simulation` package.
- Random and heuristic agents.
- Batch runner.
- Simulation report schema.
- Studio simulation view and comparison charts.

### Exit criteria

- A developer can run thousands of headless matches without initializing a renderer.
- Each experiment is reproducible from its recorded configuration and seeds.
- Metrics can be compared between two game versions.
- Simulation failures and timeouts are captured rather than hanging indefinitely.

**Milestone: Design Testing Alpha.**

---

## Phase 8 – Multiplayer Client and Hosted Runtime

**Objective:** Allow users to invite testers and play hosted sessions while retaining the same game definition and renderer architecture.

### Work items

1. Implement Node.js authoritative host runtime.
2. Implement player authentication and session membership.
3. Implement server-side player view projection.
4. Implement initial snapshots and revisioned updates.
5. Implement command IDs, expected revisions, idempotency, and rejection responses.
6. Implement client replica.
7. Implement reconnect and snapshot recovery.
8. Implement player-private and public event delivery.
9. Add optimistic presentation and reconciliation.
10. Add private rooms and invitation flow.
11. Add persistence for session metadata and replay data.
12. Add rate limits and resource limits.

### Tech stack

- Node.js LTS.
- WebSocket transport.
- Colyseus as an optional adapter, not a core dependency.
- PostgreSQL for persistent records and metadata.
- S3-compatible object storage for larger assets and replay files.
- Zod for message validation.
- Playwright for multi-client browser tests.

### Deliverables

- `runtime-server` and `runtime-client` packages.
- `network-protocol` package.
- Server-authoritative session management.
- Player-specific client replicas.
- Hosted private playtests.
- Reconnect and recovery behaviour.

### Exit criteria

- The server never trusts a client to validate its own move.
- Hidden information is filtered before data is sent to clients.
- Two or more clients can play the same hosted game.
- Duplicate commands do not cause duplicate state transitions.
- Reconnecting clients can restore the correct player view.
- Renderer code is unchanged between local and hosted execution.

**Milestone: Hosted Playtesting Beta.**

---

## Phase 9 – Design Versioning and AI Design Advisor

**Objective:** Preserve design history and provide useful AI analysis before allowing autonomous code changes.

### Work items

1. Add project versioning and immutable iteration references.
2. Store parent version, objective, notes, and test/simulation references.
3. Integrate with Git or an equivalent source-control workspace.
4. Build a project context index from game metadata and source structure.
5. Add AI provider abstraction and model configuration.
6. Expose read-only tools for inspecting game rules, state schema, events, tests, and simulations.
7. Add design analysis and experiment suggestions.
8. Show evidence and source/metric references for claims where possible.
9. Allow the designer to record decisions and feedback.

### Tech stack

- Git-backed project workspaces.
- PostgreSQL for project/iteration metadata.
- Object storage for reports and artifacts.
- Provider-neutral AI API adapter.
- Structured tool/function calling.
- Background job queue only when task volume justifies it.

### Deliverables

- Design history and iteration browser.
- AI Design Advisor (read-only).
- Structured project context.
- Simulation-aware analysis and suggestions.

### Exit criteria

- The advisor can explain the current game using source and metadata.
- It can compare simulation results across versions.
- Every recommendation can be tied to available evidence or clearly labelled as a hypothesis.
- The advisor cannot modify the project in this phase.

---

## Phase 10 – AI Design Agent and Controlled Code Iterations

**Objective:** Allow the agent to create proposed code changes and validate them safely.

### Work items

1. Implement isolated workspaces/branches for agent changes.
2. Define allowlisted tools for reading files, editing files, running checks, and running simulations.
3. Build a sandbox runner with resource limits and restricted network access.
4. Run formatting, type-checking, unit, integration, and property tests.
5. Run configured simulation experiments.
6. Produce code diffs and an explanation of design intent.
7. Store each proposal as a design iteration.
8. Require explicit human approval before accepting or merging a change.
9. Support rejection, revert, and comparison.
10. Log agent tool calls and sandbox outputs.

### Tech stack

- AI provider abstraction and tool orchestration.
- Git branches, worktrees, or isolated repository copies.
- Container-based sandbox as a baseline; assess stronger isolation for multi-tenant execution.
- Node.js test and simulation runners.
- PostgreSQL and object storage for iteration records and artifacts.
- Strict CPU, memory, time, and output limits.

### Deliverables

- AI Design Agent.
- Proposed code diffs.
- Isolated code execution.
- Automated validation pipeline.
- Accept/reject/revert workflow.

### Exit criteria

- Agent changes cannot reach the accepted branch without user approval.
- Untrusted project code runs outside the main application process.
- Secrets and production credentials are not accessible to the sandbox.
- Every proposed change has a reproducible test and simulation record.
- Failed tests or simulations block automatic promotion.

---

## Phase 11 – AI Design Experiments and Advanced Platform Features

**Objective:** Support multi-variant game design experiments and broaden the platform once the core product is proven.

### Work items

1. Allow an agent to create multiple branches/variants from one baseline.
2. Define experiment objectives, constraints, and protected mechanics.
3. Run comparable simulation campaigns across variants and agent profiles.
4. Compare distributions and uncertainty, not only single averages.
5. Add experiment reports and recommendations.
6. Add collaborative review and designer comments.
7. Consider optional Three.js renderer.
8. Consider shared team workspaces and managed hosting tiers.
9. ~~Add plugin/extension points after actual use cases emerge.~~ Moved forward, see [ADR 7](docs/ADR/0007-plugins.md).

### Tech stack

- Existing engine and simulation infrastructure.
- Parallel job execution, with queue/worker architecture as scale requires.
- PostgreSQL and object storage.
- React Studio analytics and collaboration UI.
- Three.js only if real games justify 3D support.

### Deliverables

- Multi-variant design experiments.
- Comparative experiment reports.
- Collaborative review workflow.
- Optional advanced renderer and hosting features.

### Exit criteria

- Designers can compare several variants under a controlled experiment configuration.
- Results retain seeds, agent versions, game versions, and metrics definitions.
- The system communicates uncertainty and limitations.
- Advanced features do not weaken the boundaries of the core architecture.

---

## 12. Milestones and Release Strategy

| Milestone | Includes | What a user can do |
|---|---|---|
| **M0 – Architecture Alpha** | Phase 0–1 | Create a game definition and compile it |
| **M1 – Headless Core Alpha** | Phase 2–3 | Execute, test, and replay games without a renderer |
| **M2 – Presentation Alpha** | Phase 4–5 | Render a game through PixiJS using a neutral contract |
| **M3 – Local Studio Alpha** | Phase 6 | Develop and play a local browser prototype |
| **M4 – Design Testing Alpha** | Phase 7 | Run batches of simulations and compare results |
| **M5 – Hosted Playtesting Beta** | Phase 8 | Invite people to play private hosted prototypes |
| **M6 – AI Advisor Preview** | Phase 9 | Ask questions about game rules and test results |
| **M7 – AI Design Agent Preview** | Phase 10 | Generate tested, reviewable code iterations |
| **M8 – Design Experiment Platform** | Phase 11 | Compare multiple AI-assisted design variants |

A sensible first public release is likely M3 or M4: a developer can define a game, execute it headlessly, render it, and inspect it locally. Hosted multiplayer and AI can follow without delaying the core open-source engine.

---

## 13. Testing Strategy

Testing should be layered and should not rely exclusively on visual browser tests.

### State Engine

- Unit tests for command validation and transitions.
- Determinism tests using fixed seeds and command sequences.
- Property-based tests for state invariants.
- Serialization and restore tests.
- Replay equivalence tests.

### Game SDK and reference games

- Contract tests for each game definition.
- Illegal command tests.
- End-game and scoring tests.
- Hidden-information projection tests.
- Generated command sequence tests where applicable.

### Presentation System

- Tests from PlayerView to Presentation Model.
- Tests from Interaction Intent to Game Command.
- Tests for world/screen layout calculations.
- Tests that the adapter never requires complete GameState.

### Renderer

- Unit tests for reconciler and layout helpers.
- Browser tests for pointer interaction and camera controls.
- Lifecycle tests for mount, resize, update, and destroy.
- Performance tests using representative board sizes.
- Accessibility checks for keyboard navigation and overlays.

### Multiplayer

- Multi-client integration tests.
- Hidden-information leakage tests.
- Duplicate command and stale revision tests.
- Reconnect and recovery tests.
- Authorization and rate-limit tests.

### AI sandbox

- Tests proving no production secrets are available.
- Network access restrictions.
- CPU, memory, and time limit enforcement.
- Tests proving changes require approval.
- Regression checks before accepting an iteration.

---

## 14. Observability and Quality Metrics

Track platform health separately from game design metrics.

### Platform metrics

- Time to create and start a local game.
- Renderer frame time and resource usage.
- Headless matches per second.
- Test and simulation failure rates.
- Hosted command round-trip time.
- Reconnect success rate.
- Snapshot and patch payload sizes.
- Sandbox timeout and failure rates.

### Game design metrics

- Win rate by seat/position.
- Score distribution.
- Match duration distribution.
- Turn/round count.
- Action usage frequency.
- Resource economy and card usage.
- Stalemate and completion rates.
- Performance against different player-agent strategies.

Always store enough experiment metadata to reproduce a result: game version, engine version, seed policy, agent versions, simulation configuration, and metrics definitions.

---

## 15. Risks and Mitigations

| Risk | Why it matters | Mitigation |
|---|---|---|
| Over-generalising the SDK | Too many abstractions delay real games | Validate with several reference games; keep helpers optional |
| Renderer leaks into game code | Destroys portability and headless execution | Enforce package dependency rules in CI |
| Presentation Contract becomes too complex | Becomes a second full UI framework | Start with small primitives; extend only for proven game needs |
| Hidden information leaks | Can compromise multiplayer games | Server-side projection before serialization; leakage tests |
| Client/server state drift | Causes invalid interactions and confusing UX | Revisions, command IDs, snapshots, reconciliation |
| Non-deterministic rules | Breaks replay and simulation reproducibility | Seeded RNG and explicit inputs |
| Simulation agents are weak | Can produce misleading balance conclusions | Multiple agent styles and human playtesting |
| AI changes damage a project | Generated code may be incorrect or insecure | Isolated branch, sandbox, tests, simulations, human approval |
| Hosted infrastructure becomes expensive | Simulation and multiplayer workloads can grow | Usage limits, quotas, metering, optional managed services |
| Premature 3D investment | Adds complexity before product value is proven | Keep Three.js as a later renderer adapter |

---

## 16. Security, Privacy, and Trust Boundaries

Security should be designed into the hosted architecture, not added at the end.

- Treat all browser commands and project uploads as untrusted.
- Derive player identity from authenticated server sessions.
- Validate every command on the authoritative server.
- Filter player views before serialization.
- Do not expose secret deck order, hidden cards, or other players' private objectives.
- Apply request limits and per-session command limits.
- Keep hosted game code isolated from the host application.
- Run AI-modified or user-supplied code in a sandbox.
- Keep secrets out of source workspaces and sandbox environments.
- Audit administrative access to full game state.
- Provide data export and deletion mechanisms appropriate to the hosted service.

---

## 17. Open-Source and Commercial Model

A possible open-core split:

### Open-source foundation

- Game SDK.
- State Engine.
- Local and headless runtimes.
- Presentation Contract and SDK.
- PixiJS renderer.
- Test Kit.
- Basic simulation runner.
- Self-hostable multiplayer runtime where practical.
- Basic Studio.

### Potential managed or premium services

- Managed multiplayer hosting.
- Private playtesting rooms and invitations.
- Hosted simulation workers.
- Team collaboration and review.
- Long-term experiment history and analytics.
- Managed asset storage and deployment.
- AI usage and agent execution.

Do not make the open-source engine artificially incomplete. The managed offering should primarily sell convenience, hosted compute, collaboration, and operational support.

Choose the project license before public release. MIT and Apache-2.0 are common permissive options; review contributor and dependency licensing before publishing. This plan is not legal advice.

---

## 18. Definition of Done for a Game Project

A game should be considered ready for local playtesting when:

- It implements the Game Definition contract.
- It can run headlessly.
- Its transitions and RNG are deterministic under a fixed seed.
- Its core rules have unit and integration tests.
- It has a player-view projection.
- It has a game-specific presentation adapter.
- It can render through the selected renderer.
- All gameplay interactions are routed through intents and game commands.
- It can be replayed from a recorded seed and command sequence.

A game should be considered ready for hosted playtesting when, in addition:

- Its server-side commands are validated.
- Player-specific views do not leak hidden information.
- Reconnect and stale revision handling work.
- Its multiplayer scenarios have integration tests.
- It has sensible limits on match duration, player count, and command rate.

A game should be considered ready for AI-assisted iteration when, in addition:

- Its code can be built in an isolated workspace.
- Its tests and simulations can run unattended with limits.
- Its design versions and experiment records are preserved.
- Agent proposals require human approval before acceptance.

---

## 19. Immediate Next Steps

The recommended next actions are deliberately narrow:

1. Create the monorepo and CI pipeline.
2. Write and approve the first ADRs: State Engine independence, deterministic transitions, renderer boundary, PlayerView privacy, and application-versus-game UI ownership.
3. Implement the minimal `GameDefinition` and `GameSession` contracts.
4. Build one complete headless reference game.
5. Build a second reference game with a different board or rules structure to test whether the abstractions are genuinely reusable.
6. Implement the Presentation Contract only after the State Engine can produce stable player views and domain events.
7. Build the first renderer as a consumer of that contract, not as the source of game logic.

### The most important implementation rule

**One game definition, one authoritative rules model, multiple runtimes, multiple presentation adapters, and replaceable renderers.**

The same game should be runnable headlessly, locally in a browser, or in a hosted multiplayer session without changing its rules implementation. The renderer should only know the Presentation Contract, and React should only know the application lifecycle.

That separation is the foundation that makes the platform reusable, testable, self-hostable, and suitable for later AI-assisted game design.

---

## Appendix A – Core Interaction Flow

```mermaid
sequenceDiagram
    actor Player
    participant Renderer
    participant Adapter as Presentation Adapter
    participant Runtime
    participant Engine as State Engine
    participant Rules as Game Definition

    Player->>Renderer: Click/select game element
    Renderer->>Adapter: InteractionIntent
    Adapter->>Runtime: GameCommand
    Runtime->>Engine: Submit command
    Engine->>Rules: Validate and transition
    Rules-->>Engine: New state + domain events
    Engine-->>Runtime: Accepted/rejected result
    Runtime->>Adapter: PlayerView + events
    Adapter->>Adapter: Build Presentation Model and effects
    Adapter->>Renderer: Model + effects
    Renderer-->>Player: Updated game experience
```

## Appendix B – Recommended Initial Reference Game Set

| Game | Architectural capability exercised |
|---|---|
| Tic-tac-toe | Basic turns, state transitions, and win conditions |
| Checkers | Movement, captures, chained actions, promotion |
| Nine Men's Morris | Graph board, phases, placement and movement |
| Oware | Resource distribution, capture, scoring |
| Hearts | Hidden information, hands, player-specific views |
| Backgammon | Randomness, dice, movement constraints |

Use these as engineering validation games. Confirm the legal and licensing status of specific names, rule texts, artwork, and branding before commercial distribution of any adaptation. Traditional mechanics do not grant rights to copy modern editions' protected assets or text.

---

**End of document.**
