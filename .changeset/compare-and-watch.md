---
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-cli': patch
'@boardgame-studio/studio-pages': patch
'@boardgame-studio/studio-protocol': patch
---

`findKeyMatches` of `runtime-batch` finds the quickest, the longest, the closest and the clearest match of a simulation. The local server plays a match of a result again, and `studio-pages` opens it as a replay for the program around it (`recording`).

`pairViews` puts the charts of two results beside each other, on the same scale and with the same colors. `drawChart` takes the width of the place for a chart.

The controls of a playtest and of a replay have colors by what they do, and the collapsed sidebar of a replay has all of them.
