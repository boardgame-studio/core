---
'@boardgame-studio/plugin-playing-cards': patch
'@boardgame-studio/plugin-board-graph': patch
'@boardgame-studio/plugin-ismcts': patch
---

The plugins name the platform version that they come with. In 0.1.0-next.0 they asked for ^0.0.0, so a game that used one did not load.
