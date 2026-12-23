---
'@boardgame-studio/runtime-sandbox': patch
---

A `continue` step may carry `fallback: true`. It plays one random legal move for the server agent whose turn it is, without running the agent's code, so that a host can go on after an agent crashed, took too long or chose an illegal move. `checkStepResult` checks that a fallback plays exactly one move. A game without `getAvailableActions` has no fallback, and the step fails with `NO_AVAILABLE_ACTIONS`.
