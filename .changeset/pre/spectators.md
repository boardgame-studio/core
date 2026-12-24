---
'@boardgame-studio/sdk': patch
'@boardgame-studio/core-engine': patch
'@boardgame-studio/core-testkit': patch
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/runtime-local': patch
'@boardgame-studio/runtime-sandbox': patch
'@boardgame-studio/studio-cli': patch
---

A game can have spectators: `spectators` of `defineGame` says what someone without a seat sees, and `checkGame` checks that it is only what every player knows. Updates for them have the `playerId` `SPECTATOR_ID`. The sandbox and a recording give them for each revision, a description says whether a game has them, and "Show as" in the Studio shows them.
