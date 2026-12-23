# @boardgame-studio/runtime-sandbox-node

## 0.1.0-next.7

### Patch Changes

- Updated dependencies [[`3fdfd8b`](https://github.com/boardgame-studio/core/commit/3fdfd8b64ad2fcaa32b138d504accf2da2b2aef0)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.7

## 0.1.0-next.6

### Patch Changes

- Updated dependencies [[`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.6

## 0.1.0-next.5

### Patch Changes

- Updated dependencies []:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.5

## 0.1.0-next.4

### Patch Changes

- Updated dependencies [[`0ef134c`](https://github.com/boardgame-studio/core/commit/0ef134c16f11431b540e039fd692e66c6a7d4702)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.4

## 0.1.0-next.3

### Patch Changes

- Updated dependencies [[`51dae86`](https://github.com/boardgame-studio/core/commit/51dae867b5e7847130872093d0f932ad4f6760a8)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.3

## 0.1.0-next.2

### Minor Changes

- [#63](https://github.com/boardgame-studio/core/pull/63) [`35e5f76`](https://github.com/boardgame-studio/core/commit/35e5f7649cf0f1248392b6273d27fa44f57983b5) Thanks [@maleksandar](https://github.com/maleksandar)! - A new package that runs a game bundle's steps in Node.js worker threads (ADR 14): one worker per bundle or a fresh one per step, a deadline that stops it, size limits, and no imports, environment variables or network globals for the bundle.

### Patch Changes

- [#65](https://github.com/boardgame-studio/core/pull/65) [`a0320ec`](https://github.com/boardgame-studio/core/commit/a0320ec540c8e0200da75b048b4a203f568f5709) Thanks [@maleksandar](https://github.com/maleksandar)! - Tested against bundles that try to break the sandbox: endless loops, a blocked thread, huge or deep states, thousands of events, running out of memory, a throwing view, attempts to reach the network, files or process, and data kept in module globals.
- Updated dependencies [[`3a57ee5`](https://github.com/boardgame-studio/core/commit/3a57ee5d398c9ac181bfef523080214e992106ac), [`da2d251`](https://github.com/boardgame-studio/core/commit/da2d2516cdc4ff278afaf870cba1eaeb21270a01)]:
  - @boardgame-studio/runtime-sandbox@0.1.0-next.2
