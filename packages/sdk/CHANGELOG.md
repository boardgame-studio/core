# @boardgame-studio/sdk

## 0.1.0-next.7

No changes in this release.

## 0.1.0-next.6

### Patch Changes

- [#83](https://github.com/boardgame-studio/core/pull/83) [`1c01f26`](https://github.com/boardgame-studio/core/commit/1c01f26072065befa5b2aa599eddf337377fbca6) Thanks [@maleksandar](https://github.com/maleksandar)! - The bundle manifest may list `agentNames`, the export names of the agents in `agents.js`, and `bgs build` writes them, so that a host can offer the computer players without running the game's code. Bundles without the field still load. A host must read this version before it receives such bundles, because older readers refuse unknown fields.

## 0.1.0-next.5

No changes in this release.

## 0.1.0-next.4

No changes in this release.

## 0.1.0-next.3

No changes in this release.

## 0.1.0-next.2

No changes in this release.

## 0.1.0-next.1

No changes in this release.

## 0.1.0-next.0

### Minor Changes

- [`5a2e817`](https://github.com/boardgame-studio/core/commit/5a2e817423d08c6bd3deff4252b099639a9e577c) Thanks [@maleksandar](https://github.com/maleksandar)! - The first published prerelease of the core: the Game SDK, the engine and runtimes, renderer protocol version 2 and its kits, the plugins, the game bundle, and the `bgs` command with the Studio.
