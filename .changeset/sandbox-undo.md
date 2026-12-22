---
'@boardgame-studio/runtime-sandbox': patch
---

A new `undo` step takes back the last commands and timeouts (`steps`, one by default) in a match that started with `allowUndo`. Server agents do not move after it, as in the Studio; a `continue` step lets them. `checkStepResult` checks that an undo makes one revision, ends the history with an undo and lets no agent move. The conformance suite probes an undo after the first move.
