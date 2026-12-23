---
'@boardgame-studio/sdk': patch
'@boardgame-studio/runtime-sandbox': patch
'@boardgame-studio/runtime-sandbox-node': patch
'@boardgame-studio/runtime-batch': patch
---

A sandbox makes the report of a match: `report` of a `GameExecutionProvider`, checked with `checkReport`. A bundle source can have `metrics`, and the description of a game lists them. A provider answers every call with `runInSandbox`.
