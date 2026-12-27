---
'@boardgame-studio/renderer-kit-pixi': patch
---

The access layer can be updated again while it removes the focused button. Before, a renderer that painted on `focusout` could stop with a `NotFoundError`.
