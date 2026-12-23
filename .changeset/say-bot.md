---
'@boardgame-studio/sdk': patch
'@boardgame-studio/core-testkit': patch
'@boardgame-studio/runtime-headless': patch
'@boardgame-studio/runtime-local': patch
'@boardgame-studio/runtime-sandbox': patch
'@boardgame-studio/runtime-sandbox-node': patch
'@boardgame-studio/studio-protocol': patch
'@boardgame-studio/studio-project': patch
'@boardgame-studio/studio-cli': patch
'@boardgame-studio/plugin-ismcts': patch
---

A computer player is now a **bot** everywhere, because "agent" means an AI model to most people. To move a game:

- In `game.json`, set `"manifestVersion"` to 3 and rename `"agents"` to `"bots"`. Versions 1 and 2 still open, with a notice.
- Make the default export of that module a list from the new `defineBots`, with an `id`, a `name` and an optional `description` for each bot. A module without the list still offers its exports.
- Rename `PlayerAgent` to `Bot`, `AnyAgent` to `AnyBot`, `randomAgent` to `randomBot`, `isAgent` to `isBot`, `createSearchAgent` to `createSearchBot`, and `findAgents` to `findBots`, which now gives entries with the bot in `bot`.
- Hosts rename the options `agents`, `agentDelay` and `agentTimeLimit` to `bots`, `botDelay` and `botTimeLimit`.

Bundles have version 2 with `bots`, and hosts still run version 1. The sandbox contract has version 2 with `bots`, `botMoves` and `maxBotMoves`, and a provider has a new `describe`, which gives the bots and the options of a game to a host that never runs the game's code. `createOptionForm` is now in `studio-protocol`. Saved matches and settings from before are still read.
