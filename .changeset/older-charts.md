---
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-pages': patch
'@boardgame-studio/studio-cli': patch
---

An older build can lack a metric that `analytics.json` names. `fitAnalytics` reads the settings for it, and says what is missing. `bgs simulate --build` plays such a build, and the numbers of a replay keep the sections of the game. `bgs build` still refuses a name that does not exist.
