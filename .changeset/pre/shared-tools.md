---
'@boardgame-studio/core-engine': patch
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/runtime-remote': patch
'@boardgame-studio/studio-pages': patch
---

`studio-pages/tools` has the tools beside a match as one component (`MatchTools`), with a style for a page that has a look of its own (`tools.css`), and the end screen (`EndScreen`). `reportOf` makes what they show from a recording.

`recordInSandbox` also gives the saved match, who saw each event and the log in the words of the game. With `last` it gives the end of a match that goes on, and what each player can do. `MoveLog` and `SightFinder` are in `core-engine` now.

`connectMatch` can `reconnect` for another seat. A replay has buttons to the start and to the end.

The filter on the page Replays stays after a replay.
