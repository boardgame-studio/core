---
'@boardgame-studio/sdk': patch
'@boardgame-studio/core-engine': patch
'@boardgame-studio/core-testkit': patch
'@boardgame-studio/renderer-protocol': patch
'@boardgame-studio/runtime-local': patch
'@boardgame-studio/studio-protocol': patch
'@boardgame-studio/studio-project': patch
'@boardgame-studio/studio-cli': patch
---

A game can list the colors of its pieces, `colors` in `game.json`, and each seat chooses one before a match. Clients get them as `colors` in every update, beside the names. `assignColors` gives a free color to who chose none.
