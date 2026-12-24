---
'@boardgame-studio/sdk': patch
'@boardgame-studio/runtime-sandbox': patch
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-cli': patch
---

Every game that lists its actions offers the bot `Random` in a sandbox too, in the description of a bundle and in a match, unless it has a random bot of its own. `offerBots` and `RANDOM_BOT` share the rule between hosts.
