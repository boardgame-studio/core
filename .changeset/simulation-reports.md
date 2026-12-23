---
'@boardgame-studio/sdk': patch
'@boardgame-studio/core-engine': patch
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-cli': patch
---

Every match can get a report: how it ended, winners, scores, turns, actions, choices, and how long people thought. `createMatchReport` makes it from a saved match, so real and simulated matches give the same one. A game lists what else to track with `defineMetrics`, in the module that `metrics` in `game.json` names. A batch of matches becomes a simulation report, which can be shown as one HTML page with charts.
