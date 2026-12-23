# ADR 23: The game folder has standard places

- Status: Accepted
- Date: 2026-12-23
- Builds on: [ADR 9](0009-repository-layout.md), [ADR 13](0013-game-bundle.md), [ADR 16](0016-compatibility.md)

## Context

Every game has the layout of ADR 9, and still had to repeat it in `game.json`: the paths of the rules, the bots, the metrics, the assets, and each client and guide. A path that was left out meant that the part did not exist, so a new `core/src/bots` did nothing until somebody noticed.

A bundle was named by the hash of its files. A new name, description or order of the clients changed no file, so the platform got a bundle with a hash that it had already, and refused it.

## Decision

- **Each part has a standard place**, listed in [STUDIO.md](../STUDIO.md#the-game-folder). From version 4 of `game.json`, a part that the file leaves out is in its standard place when that place exists. Only the rules are required. Versions 1 to 3 keep their meaning, so no game changes by itself.
- **`game.json` says what the game is, and where a part is only when it is elsewhere.** New optional fields are `defaultClient`, `cover` and `background`.
- **A mistake stops the build**, and the message names the file and what to do: a standard folder without its `index.ts`, a path that does not exist, two places for one part, an image of another type or over 2 MB, a guide without a heading. When `game.json` lists the clients, a folder that it leaves out is only mentioned, because an unfinished client is no mistake.
- **One checker decides.** `completeManifest` of the SDK takes `game.json` and a way to look into the folder. It does not read a disk itself, so `bgs build`, `bgs dev` and the platform refuse a folder for the same reasons.
- **A bundle has everything written out**, so that a host never knows the standard places. This is version 3 of the bundle: it adds `cover` and `background`.
- **The content hash of a bundle covers its whole manifest**, not only its files. Bundles of versions 1 and 2 stay valid under their own rule, and keep their names.
- **Guides are in `docs/guides`**, and not in all of `docs`, so that the notes of a designer never reach the players by accident.

A host that reads only version 2 refuses a new bundle, so the platform must be updated before games that are built with this version are published there.

## Not chosen

- **Finding parts anywhere in the folder:** a moved or copied file would change the game without a word.
- **The standard places also for versions 1 to 3:** a game that left out its bots on purpose would get them.
- **A tool that rewrites `game.json`:** the old versions still open, and removing the paths by hand takes a minute.
- **Allowing changes of the details of a stored bundle:** then one name would stand for two different builds, and a bundle could no longer be kept in a cache for ever.
