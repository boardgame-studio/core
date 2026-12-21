---
'@boardgame-studio/runtime-sandbox-node': patch
---

Tested against bundles that try to break the sandbox: endless loops, a blocked thread, huge or deep states, thousands of events, running out of memory, a throwing view, attempts to reach the network, files or process, and data kept in module globals.
