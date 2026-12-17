# 1. The State Engine is independent, and the SDK owns the game contract

- Status: Accepted
- Date: 2026-12-17

## Context

The same game must run in tests, simulations, a browser, and a hosted server. That works only if the rules and the engine know nothing about where they run.

The development plan places the `GameDefinition` types in the SDK. Its diagram also makes the SDK depend on the engine. The engine needs those same types to run a game, so the two packages would depend on each other.

## Decision

**The SDK owns the contract, and the engine depends on the SDK.** This reverses the `SDK --> CORE` arrow in the plan.

```mermaid
flowchart LR
    GAME[Game rules] --> SDK[game-sdk]
    ENGINE[state-engine] --> SDK
    RUNTIME[Runtimes] --> ENGINE
    RUNTIME --> SDK
```

- `game-sdk` contains the contract types, the random number API, and optional helpers. It depends on no other platform package.
- `state-engine` runs any `GameDefinition`. It never imports a specific game.
- Game rules import only `game-sdk`. They never import the engine or a runtime.
- Both packages run anywhere JavaScript runs. They use no DOM, Node.js, React, or renderer APIs.
- Runtimes depend on the engine. The engine never depends on a runtime.

## Consequences

- A game installs one small package and does not pull in the engine.
- The engine can change internally without breaking games.
- A change to the contract affects every game, so it needs more care than a change to the engine.
- Core packages compile without DOM and Node.js types. Using `document` or `process` there is a type error.
- CI checks the allowed imports between packages.

## Alternatives considered

- **The engine owns the contract.** Every game would then depend on the engine, only to get its types.
- **A third package owns the contract.** This is also free of cycles, but it adds a package with no separate purpose today. We can still split it out later.
