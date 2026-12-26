---
'@boardgame-studio/studio-cli': minor
'@boardgame-studio/studio-project': minor
'@boardgame-studio/studio-protocol': minor
'@boardgame-studio/studio-pages': minor
---

Uploads are in `studio-project`, so the Studio app can send a build or a result without running code of the game. Every file of a build must fit the hash in its manifest, and no link is followed. The settings know keys that the app keeps encrypted. Builds and the local server run no configuration of PostCSS, and give the game no `.env` files.
