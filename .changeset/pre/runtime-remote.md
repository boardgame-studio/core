---
'@boardgame-studio/runtime-remote': patch
---

A new package: `connectMatch` plays a hosted match in a browser, with the same renderer session as a local match, over a WebSocket. It reconnects with a new ticket, sends unanswered commands again with their IDs, and reports the connection status, which `showConnection` shows to the player.
