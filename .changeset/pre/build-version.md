---
'@boardgame-studio/studio-cli': patch
---

`bgs build` asks what the build changes, and writes the next version to `game.json`. `--patch`, `--minor`, `--major` and `--keep` answer without the question, and without a terminal the version stays. `bgs build --upload` sends the build and its source to the platform, where only its owner sees it until they release it.
