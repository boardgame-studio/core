---
'@boardgame-studio/core-engine': minor
'@boardgame-studio/runtime-batch': minor
'@boardgame-studio/studio-protocol': minor
'@boardgame-studio/studio-pages': minor
'@boardgame-studio/studio-cli': minor
---

The tab Analysis of a replay shows the numbers of the match at each move: turns, moves and choices, and all metrics of the game, with lines through the match.

- `analyzeSteps` of the engine measures a replay at each revision. `analyzeInSandbox` and `checkAnalysis` of `runtime-batch` do it in a sandbox.
- `MatchTools` takes `analysis`, `analytics` and the control `analyze`. Without the control, there is no tab.
- The tools beside a match start as icons. `startsOpen` opens them at once, and `shown` says which match is on the screen.
