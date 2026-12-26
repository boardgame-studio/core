---
'@boardgame-studio/sdk': patch
'@boardgame-studio/studio-pages': patch
'@boardgame-studio/studio-cli': patch
'@boardgame-studio/studio-project': patch
'@boardgame-studio/studio-protocol': patch
---

`studio-pages` is the page around a running game: matches, replays, saves and the tools beside it. The Studio app and `bgs dev` both show it, so a change reaches both. They have the look of the platform's site now, which is dark. The program around the page can add a menu with pages of its own, and a match goes on behind them.

The form for a new match looks like the page Playtest of the site: play with bots, or against yourself in every seat. **Build** chooses what you play: your files as they are now, or one of your builds.

Everything that the tools make for a game is in a folder for its version now, such as `.bgs/0.3.0`: the `build`, your `saves`, your `playtests` and the results of `simulations`. The Studio keeps each playtest as it goes on, and **Continue a match** on the page Playtest leads back into it. **Replays** has all matches, finished or not, of all builds or of one. A new build replaces the last one of the same version. Older files in `.bgs/bundle`, `.bgs/saves` and `.bgs/reports` stay, but the tools do not read them anymore.

The tools beside a match have a border to drag. Past a point, or after a double click, they collapse, which leaves a narrow bar with undo, pause, restart and leave. You can paste the key for uploads in the settings.
