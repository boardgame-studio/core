---
'@boardgame-studio/sdk': patch
'@boardgame-studio/studio-pages': patch
'@boardgame-studio/studio-cli': patch
'@boardgame-studio/studio-protocol': patch
---

The bar above a playtest shows the players, as on the platform's site: whose turn it is, who waits, and who is a bot or won.

`bgs upload --build 0.3.0` sends a build that you have already. `bgs simulate --progress` says on lines of JSON how many matches are over, in all and in each thread, for a program that runs it. `studio-pages` gives the program around it the game with its bots, the builds, the results of simulations and the parts of its menu.
