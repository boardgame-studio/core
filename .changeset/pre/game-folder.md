---
'@boardgame-studio/sdk': patch
'@boardgame-studio/studio-project': patch
'@boardgame-studio/studio-protocol': patch
'@boardgame-studio/studio-cli': patch
---

Version 4 of `game.json`: the Studio and `bgs build` find the rules, bots, metrics, clients, assets, cover, background and guides in their standard places, and the file names a path only for a part that is elsewhere. Older versions keep their meaning. Bundles have version 3, with a cover and a background, and their content hash covers the whole manifest.
