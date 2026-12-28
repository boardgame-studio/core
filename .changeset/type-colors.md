---
'@boardgame-studio/studio-pages': minor
---

- **Colors:** in a match, a color belongs to a type of command or event, and not to single moves. It is in the list of types of the search, and counts for all matches of the game in this browser. A move whose command and events have several colors shows all of them.
- **Search:** the list of types allows several types. The address of the page has each of them.
- **Drawer of a replay:** the row of a player has the same height in every match. With a few moves, it was much too high.
- **Graphs of a replay:** each has a maximum height. The values of the players are beside each other, and scroll when they do not fit.
- **Narrow windows:** all tools and the controls of a replay are in one panel below the game, the `dock`, with tabs. In place of a strip at the side, the tabs stay when the panel is folded, and a click on one opens it. A page that lays out `MatchTools` itself gives the `dock` the place of the `drawer`, which `layout.css` does.
