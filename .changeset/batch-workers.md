---
'@boardgame-studio/runtime-batch': patch
'@boardgame-studio/studio-cli': patch
---

Simulations can run in several workers. A match that hangs, stalls, crashes or needs too much memory is stopped and recorded with its seed, and the others go on. A run reports its progress and can be cancelled. `runBatch` has `onTurn`, which says how far a match is.
