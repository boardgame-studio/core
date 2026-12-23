# @boardgame-studio/runtime-sandbox

## 0.1.0-next.7

### Patch Changes

- [#86](https://github.com/boardgame-studio/core/pull/86) [`3fdfd8b`](https://github.com/boardgame-studio/core/commit/3fdfd8b64ad2fcaa32b138d504accf2da2b2aef0) Thanks [@maleksandar](https://github.com/maleksandar)! - A `continue` step may carry `fallback: true`. It plays one random legal move for the server agent whose turn it is, without running the agent's code, so that a host can go on after an agent crashed, took too long or chose an illegal move. `checkStepResult` checks that a fallback plays exactly one move. A game without `getAvailableActions` has no fallback, and the step fails with `NO_AVAILABLE_ACTIONS`.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.7
  - @boardgame-studio/sdk@0.1.0-next.7

## 0.1.0-next.6

### Patch Changes

- [#83](https://github.com/boardgame-studio/core/pull/83) [`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6) Thanks [@maleksandar](https://github.com/maleksandar)! - A new `undo` step takes back the last commands and timeouts (`steps`, one by default) in a match that started with `allowUndo`. Server agents do not move after it, as in the Studio; a `continue` step lets them. `checkStepResult` checks that an undo makes one revision, ends the history with an undo and lets no agent move. The conformance suite probes an undo after the first move.
- Updated dependencies [[`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6)]:
  - @boardgame-studio/sdk@0.1.0-next.6
  - @boardgame-studio/core-engine@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.5
  - @boardgame-studio/sdk@0.1.0-next.5

## 0.1.0-next.4

### Patch Changes

- [#75](https://github.com/boardgame-studio/core/pull/75) [`0ef134c`](https://github.com/boardgame-studio/core/commit/0ef134c16f11431b540e039fd692e66c6a7d4702) Thanks [@maleksandar](https://github.com/maleksandar)! - A refused step gives the engine's whole refusal: `source` (`engine` or `rules`), `code`, `message`, and the game's `details`, so a host can pass it on as the renderer protocol's `Refusal`.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.4
  - @boardgame-studio/sdk@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- [#73](https://github.com/boardgame-studio/core/pull/73) [`51dae86`](https://github.com/boardgame-studio/core/commit/51dae867b5e7847130872093d0f932ad4f6760a8) Thanks [@maleksandar](https://github.com/maleksandar)! - Each revision of a committed step gives `timeLimit`, the time limit that holds after it, so a host can start the game's turn timers and send `timeout` steps.
- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.3
  - @boardgame-studio/sdk@0.1.0-next.3

## 0.1.0-next.2

### Minor Changes

- [#62](https://github.com/boardgame-studio/core/pull/62) [`3a57ee5`](https://github.com/boardgame-studio/core/commit/3a57ee5d398c9ac181bfef523080214e992106ac) Thanks [@maleksandar](https://github.com/maleksandar)! - A new package with the contract for running a game bundle's steps in a sandbox (ADR 14): the step request and result, `ExecutionLimits`, `executeStep` for inside the sandbox, and `checkStepResult` for the trusted side.

- [#64](https://github.com/boardgame-studio/core/pull/64) [`da2d251`](https://github.com/boardgame-studio/core/commit/da2d2516cdc4ff278afaf870cba1eaeb21270a01) Thanks [@maleksandar](https://github.com/maleksandar)! - `checkConformance` plays matches on a provider and on a reference, and fails when the bytes differ, when a second run on the same provider differs (data kept in module globals), or when a step fails `checkStepResult`. `createInProcessProvider` is the reference.

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/core-engine@0.1.0-next.2
  - @boardgame-studio/sdk@0.1.0-next.2
