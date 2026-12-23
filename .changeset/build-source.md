---
'@boardgame-studio/studio-cli': patch
---

`bgs build` writes `.bgs/build-source.json` beside the bundle: the hash of each source file that it used. A host can tell from it whether a build is out of date.
