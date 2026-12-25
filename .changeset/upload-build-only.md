---
'@boardgame-studio/studio-cli': patch
---

`bgs build --upload` sends only the finished build, and no longer the source of the game. The platform keeps no source. `analytics.json` still goes beside the build, because it chooses the charts there. The platform takes results of a simulation only when it has their build.
