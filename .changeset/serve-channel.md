---
'@boardgame-studio/studio-cli': minor
'@boardgame-studio/studio-protocol': minor
---

`bgs serve` opens no port. Its connections come from the Studio app through a pipe, so it can run in a sandbox. The servers of the games in `bgs dev` and `bgs studio` have no ports of their own either.
