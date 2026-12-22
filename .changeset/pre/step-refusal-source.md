---
'@boardgame-studio/runtime-sandbox': patch
---

A refused step gives the engine's whole refusal: `source` (`engine` or `rules`), `code`, `message`, and the game's `details`, so a host can pass it on as the renderer protocol's `Refusal`.
