---
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-cli': patch
---

`bgs simulate` builds a game, lets its bots play many matches, and writes a report with charts. It can run the experiment of a report again. An optional `analytics.json` in the game folder chooses which numbers a report shows, in what order and with which charts. `combineReports`, `createView` and `drawChart` do the same for the reports of real matches.
