---
'@boardgame-studio/studio-cli': patch
---

`bgs build --upload` sends only the files that belong to the game: `core/`, `client/`, `docs/`, the files of a game beside them, and what the build used. Lock files, test settings and tooling stay on the computer.
