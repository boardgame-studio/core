---
'@boardgame-studio/studio-protocol': patch
'@boardgame-studio/studio-cli': patch
---

`bgs serve` runs one game for the coming Studio app: on a free port, without the list of games, and until the app is gone. `CONTRACT_VERSION` of `studio-protocol` replaces `MESSAGE_VERSION`: one number for the messages, the local API and the line that `bgs serve` prints, which `readServedGame` reads.
