---
'@boardgame-studio/studio-pages': patch
'@boardgame-studio/studio-cli': patch
'@boardgame-studio/studio-protocol': patch
'@boardgame-studio/plugin-sound': patch
---

A match has a button for full screen, with a small tongue at the top that shows the bar again. The preview has the screens of popular devices, aspect ratios and any size (`useScreen`, `placeScreen`), instead of `SCREENS` and `getScale`. The keys of shortcuts show while `showKeys` says so, and not on hover. Lists of matches and reports can select several and delete them (`ui/selection`, `ui/select-box`), and `onDelete` of `Analytics` gets `matchIds`. `bgs simulate --build <version>` plays a build that is there, and `GET builds/<version>` says who can play it. The game page loads the renderer before the first match, and `ready` of a sound settles when the music plays, so that a renderer can wait with a large scene.
