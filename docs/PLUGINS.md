# Plugins

A plugin is a library of game elements that several games can use, such as playing cards. It brings their logic, their look, and their images into the game. It does not change the Studio. [ADR 7](ADR/0007-plugins.md) explains the decisions.

## Use a plugin

1. Install the package in the folder of the game:

   ```sh
   pnpm add @boardgame-studio/playing-cards # from npm
   pnpm add ../my-cards                     # from a folder on your computer
   ```

2. List it in `game.json`:

   ```json
   "plugins": ["@boardgame-studio/playing-cards"]
   ```

3. Import its code, and use its assets by their ID:

   ```js
   import { getCardFace } from '@boardgame-studio/playing-cards/presentation';

   const back = { asset: 'playing-cards:card-back' };
   ```

`bgs dev` checks the plugins and says what is wrong, for example when one is not installed. Only the game lists plugins. The Studio has none of its own, so everybody who opens the game gets the same ones.

A plugin runs with your permissions, like every npm package. Install only plugins that you trust.

## Write a plugin

A plugin does not have to be published. A folder is enough:

```text
my-cards/
├── plugin.json
├── package.json
├── src/
│   ├── rules/index.ts
│   └── presentation/index.ts
└── assets/
    └── back.svg
```

`plugin.json` says what the plugin adds:

```json
{
  "manifestVersion": 1,
  "id": "my-cards",
  "name": "My cards",
  "description": "Cards for my games.",
  "platform": "^0.0.0",
  "assets": "assets"
}
```

| Field      | Meaning                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `id`       | Lowercase words with hyphens. Two plugins of one game cannot have the same ID                          |
| `platform` | The versions of the platform that the plugin supports                                                  |
| `assets`   | The folder with images. `assets/back.svg` has the ID `my-cards:back`. Leave it out when there are none |

`package.json` has one entry for rules and one for pictures, so that rules never load a picture. `@boardgame-studio/game-sdk` is a peer dependency, because the game already has it:

```json
{
  "name": "my-cards",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./package.json": "./package.json",
    "./plugin.json": "./plugin.json",
    "./rules": "./src/rules/index.ts",
    "./presentation": "./src/presentation/index.ts"
  },
  "peerDependencies": {
    "@boardgame-studio/game-sdk": "^0.0.0"
  }
}
```

While the plugin is a folder on your computer, the Studio loads the game again after each change of its code, its assets, and `plugin.json`. Before you publish a plugin, compile it to JavaScript, because Node.js does not run TypeScript from `node_modules`.

The code of a plugin follows the same rules as the code of a game. The part for rules must be [deterministic](ADR/0002-determinism.md), and the part for pictures returns only data.

## Plugins of the platform

### Playing cards

`@boardgame-studio/playing-cards` has a deck of 52 cards, their names, simple faces, and an image for the back. Hearts and Tablić use it.

### Board graph

`@boardgame-studio/board-graph` is for boards made of places and links, such as bases joined by paths, or fronts side by side. A board is plain data:

```json
{
  "places": ["a", "b", "c", "d"],
  "links": [
    ["a", "b"],
    ["b", "c"],
    ["c", "d"],
    ["d", "a"]
  ],
  "regions": [{ "id": "middle", "border": ["a", "b", "c", "d"] }]
}
```

A region is an area that a closed ring of places surrounds. `createLine` makes a row of places, each linked to the next.

The rules part answers the questions of a game:

| Function                | Answers                                                                |
| ----------------------- | ---------------------------------------------------------------------- |
| `findBoardProblems`     | Mistakes in a board, such as a link to a missing place or an open ring |
| `getNeighbors`          | The places linked to a place                                           |
| `areAdjacent`           | Whether two places are linked                                          |
| `findReachable`         | Every place that starts reach through places that pass a test          |
| `isConnected`           | Whether a place touches what the starts reach, such as a headquarters  |
| `findSurroundedRegions` | The regions whose whole border passes a test                           |
| `findPath`              | The shortest way between two places, or `null`                         |
| `getDistance`           | The number of links on the shortest way                                |

The presentation part draws a board: `drawBoard` returns a group with regions, links, and places at the positions that the game gives. Places that the player may choose get a ring and `activate`. `placeOfNode` turns the ID of a clicked node back into a place.

Test each board of a game with `findBoardProblems`, so that a mistake in the data never reaches a match.

### ISMCTS

`@boardgame-studio/ismcts` makes a strong computer player for any game that lists its actions. It searches with Information Set Monte Carlo Tree Search: for each simulation, it guesses the hidden parts of the state, plays the match to the end, and learns which of its moves win most.

The game gives the rules and one function, `determinize`, which builds a complete state that fits what the player knows. A good guess uses everything that the view tells, such as cards that are already revealed:

```text
import { createSearchAgent } from '@boardgame-studio/ismcts/agents';

const model = { game, determinize: (view, playerId, random) => guessState(view, playerId, random) };

export const Medium = createSearchAgent(model, { iterations: 300 });
export const Hard = createSearchAgent(model, { iterations: 1500 });
```

Each export of `src/agents` is one choice in "Who plays as" in the Studio, so levels are agents with different names, such as `Easy` for the game's own greedy player.

- `iterations` is the number of simulations for each move. More is stronger and slower. Choose it so that a move takes at most about two seconds.
- `playout` chooses the moves of the quick matches. A policy that is better than random makes the search stronger with fewer simulations.
- `evaluate` scores a match that is not over after `maxDepth` commands.

The search uses only the random numbers of the player and a fixed number of simulations, never the clock. So it makes the same choice for the same view, and tests stay the same. It pauses every few simulations, so that the page can draw while it thinks.
