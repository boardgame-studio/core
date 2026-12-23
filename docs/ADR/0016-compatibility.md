# 16. Compatibility of the contracts between repositories

- Status: Accepted
- Date: 2026-12-20

## Context

After the split (M3.7), the core and the games live in separate public repositories, and the platform in a private one. Designers install the core from npm. A change to one of the six contracts of [ADR 11](0011-open-core.md) is then a change that other repositories, and other people's games, must survive.

Today each contract has a version, but no written rule for what may change:

| Contract                           | Version today                                                                     |
| ---------------------------------- | --------------------------------------------------------------------------------- |
| 1. The Game SDK and other packages | `0.0.0`, one version for all (`PLATFORM_VERSION`)                                 |
| 2. The game bundle                 | `bundleVersion` 1                                                                 |
| 3. The renderer protocol           | `RENDERER_PROTOCOL_VERSION` 2                                                     |
| 4. The local server API            | none                                                                              |
| 5. The platform API contract       | does not exist yet                                                                |
| 6. The data formats                | `game.json` 2, `plugin.json` 1, saved matches 1, simulation reports to come in M4 |

## Decision

### Packages: one semantic version

- All published packages share one version (a fixed group of Changesets, [RELEASING.md](../RELEASING.md)), and `platform` in `game.json` is a range of it.
- **While the version starts with 0,** a minor version may break things, and a patch may not. Every breaking change has a changeset that says what to do.
- **From 1.0,** semantic versioning holds strictly. A deprecated export keeps working for at least one minor version, with a notice for the developer, before a major version removes it.
- **The public API** of a package is what its `exports` field reaches. Everything else is internal and may change in any version. A test keeps a list of the exported names of each package, so that every change to it shows in a pull request.

### Protocols and formats: whole-number versions

Each protocol and format has a whole number that grows only with a breaking change. A field that readers may ignore is not a breaking change. A reader refuses a version that it does not know, with a message that names both versions and what to do.

| Contract              | Who must read which versions                                                                                                                    |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Game bundle           | A host runs every bundle version that it ever accepted, because published bundles and the matches pinned to them live on                        |
| Renderer protocol     | Host and client speak one version. A host refuses another one, and the Studio explains how to move (as for version 1)                           |
| Local server API      | It gets a version (`STUDIO_API_VERSION`) that the server reports. The Studio refuses a server of another version, and says which CLI to install |
| Platform API contract | Versioned in its URL (`/v1/…`). The platform serves the previous version for a stated time after a new one                                      |
| `game.json`           | The current version, and the one before it with a notice, as today with version 1                                                               |
| `plugin.json`         | The same rule as `game.json`                                                                                                                    |
| Saved matches         | Every version that was ever written, because saved matches are records. An old one is converted when it is read                                 |
| Simulation reports    | Every version that was ever written, as saved matches (M4)                                                                                      |

### The rules version of a game

A game's own `version` belongs to its designer. A saved match or a hosted match names the rules version that it started with, and only that version continues it, as today. The platform keeps the bundle of every rules version that a match or a saved match still needs.

Since 2026-12-23 a game can also have a version for people, `version` in `game.json`, such as `1.2.0`. It names a build and says how large a change is. No program decides anything by it: whether a match can continue depends only on the version in the rules.

### Guarding the contracts

- Each version constant lives in one place, and a test fails when the shape changes without the version changing. For formats, the test reads fixtures of each supported version.
- The games repository tests against a pinned core version, and weekly against the latest prerelease (#154). It is the first outside user to notice a break.

## Consequences

- The local server API needs a version and a handshake. The Studio of one CLI can then explain a mismatch with the server of another (#153).
- Saved matches need a converter from each old version, from the first time version 2 appears.
- A list of exports per package must be kept, and updated on purpose.
- Breaking changes stay cheap while the version starts with 0, but each one needs a changeset with instructions.

## Alternatives

- **Independent versions per package:** more precise, but a designer would need a matrix of versions that work together. One version matches `platform` in `game.json` and `PLATFORM_VERSION`.
- **Reading only the current version of every format:** simpler, but published bundles and saved matches would stop working after an upgrade.
- **An API extractor for the public API:** a fuller report of types, but more tooling. A list of exported names is enough while the version starts with 0.
