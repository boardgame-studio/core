# Test games

Frozen copies of four reference games, which the tests of the Studio and the CLI copy into temporary folders (`copyGame` in `packages/studio/project/test/game-folder.ts`). The games themselves live in [boardgame-studio/games](https://github.com/boardgame-studio/games). A copy changes only when a change of the platform needs it, and then the games repository needs the same change.

Each copy has only what a game folder needs to load: `game.json`, `package.json`, the source, the assets and the guides.
