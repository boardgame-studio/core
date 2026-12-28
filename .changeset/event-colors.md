---
'@boardgame-studio/studio-pages': minor
---

- **Timeline:** it goes from the first move to the last, and a click anywhere on a move opens it. In a replay, moves can be selected and get a color, suggested or from a color wheel, which their marks in the drawer have too. The browser keeps the colors in its local storage.
- **Player bar:** the current player has their color of the timeline and the graphs. With `onShow`, a click on a player shows the game as they see it. `MatchTools` takes `colors` for games whose pieces have colors.
- **Panels:** a small tab in the middle of the edge opens and folds the tools and the drawer, in place of a button. That a replay comes from another version is an icon with an explanation.
- **Search:** without `shown`, `MatchTools` keeps the search in the address of the page.
