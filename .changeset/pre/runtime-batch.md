---
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/runtime-headless': patch
---

The new package `runtime-batch` plays many matches of one experiment with bots. The experiment says the bots for the seats, whether they rotate, the options, the number of matches and the seed. A match that breaks is recorded and the run goes on, and `replayBatchMatch` gives any match as a replay. `playMatch` has `onStart`, which hands over the session before the first move.
