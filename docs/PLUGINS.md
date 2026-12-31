# Plugins

A plugin is a library of game elements that several games can use, such as playing cards. It brings their logic, their look, and their images into the game. It does not change the Studio. [decisions/projects.md](decisions/projects.md) says why.

## Use a plugin

1. Install the package in the folder of the game:

   ```sh
   pnpm add @boardgame-studio/plugin-playing-cards # from npm
   pnpm add ../my-cards                            # from a folder on your computer
   ```

2. List it in `game.json`:

   ```json
   "plugins": ["@boardgame-studio/plugin-playing-cards"]
   ```

3. Import its code, and use its assets by their ID:

   ```js
   import { createCard, createCardBack } from '@boardgame-studio/plugin-playing-cards/dom';

   hand.append(createCard('QS'), createCardBack(host.assets));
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
│   ├── core/index.ts
│   └── dom/index.ts
└── assets/
    └── back.svg
```

`plugin.json` says what the plugin adds:

```json my-cards/plugin.json
{
  "manifestVersion": 1,
  "id": "my-cards",
  "name": "My cards",
  "description": "Cards for my games.",
  "platform": "^0.1.0-next.54",
  "levels": ["core", "dom"],
  "assets": "assets"
}
```

| Field      | Meaning                                                                                                           |
| ---------- | ----------------------------------------------------------------------------------------------------------------- |
| `id`       | Lowercase words with hyphens. Two plugins of one game cannot have the same ID                                     |
| `platform` | The versions of the platform that the plugin supports                                                             |
| `levels`   | The levels of the plugin. Each one is a subpath export of the package with the same name                          |
| `assets`   | The folder with images and sounds. `assets/back.svg` has the ID `my-cards:back`. Leave it out when there are none |

A plugin is split into levels, so that the core of a game never loads a picture:

| Level        | Holds                                                | May import                 |
| ------------ | ---------------------------------------------------- | -------------------------- |
| `core`       | The mechanics and the bots. It must be deterministic | `@boardgame-studio/sdk`    |
| `dom`        | Parts for clients in HTML                            | `core`, `renderer-kit-dom` |
| `pixi`       | Parts for clients written with Pixi                  | `core`, `pixi.js`          |
| `playcanvas` | Parts for clients in 3D with PlayCanvas              | `core`, `playcanvas`       |
| `audio`      | Sound, for a client of any technology                | `core`                     |

The core of a game may import only `core`. A client may also import the level of its own technology. Each package of a game declares what it imports, so pnpm keeps the core of a game away from the libraries for pictures. The boundaries of this repository also check the levels of our own plugins. `bgs dev` checks that `package.json` exports each level.

`package.json` has one entry for each level. `@boardgame-studio/sdk` is a peer dependency, because the game already has it. The libraries for pictures are optional peer dependencies, so a game that uses only `core` does not install them:

```json my-cards/package.json
{
  "name": "my-cards",
  "version": "1.0.0",
  "type": "module",
  "exports": {
    "./package.json": "./package.json",
    "./plugin.json": "./plugin.json",
    "./core": "./src/core/index.ts",
    "./dom": "./src/dom/index.ts"
  },
  "peerDependencies": {
    "@boardgame-studio/sdk": "^0.1.0-next.54",
    "@boardgame-studio/renderer-kit-dom": "^0.1.0-next.54"
  },
  "peerDependenciesMeta": {
    "@boardgame-studio/renderer-kit-dom": { "optional": true }
  }
}
```

Each level is an ordinary module. The `core` level knows nothing of pictures:

```ts my-cards/src/core/index.ts
import type { Random } from '@boardgame-studio/sdk';

export const SUITS = ['sun', 'moon', 'star'] as const;
export type Card = `${(typeof SUITS)[number]}-${1 | 2 | 3}`;

/** All nine cards, shuffled with the random numbers of the match. */
export function createDeck(random: Random): Card[] {
  const cards = SUITS.flatMap((suit) => [1, 2, 3].map((value) => `${suit}-${value}` as Card));
  return random.shuffle(cards);
}
```

The `dom` level draws a card for a client in HTML, with the DOM kit:

```ts my-cards/src/dom/index.ts
import { h } from '@boardgame-studio/renderer-kit-dom';
import type { Card } from '../core/index.js';

/** A card as an element, which a client places where it wants. */
export function createCard(card: Card): HTMLElement {
  return h('span', { class: 'my-card', 'data-card': card }, card.replace('-', ' '));
}
```

A test of this repository installs the plugin of this page in a game and checks it, so the example stays correct.

While the plugin is a folder on your computer, the Studio loads the game again after each change of its code, its assets, and `plugin.json`. Before you publish a plugin, compile it to JavaScript, because Node.js does not run TypeScript from `node_modules`.

The code of a plugin follows the same rules as the code of a game. The `core` level must be [deterministic](decisions/rules.md).

## Plugins of the platform

### Playing cards

`@boardgame-studio/plugin-playing-cards` has a deck of 52 cards, their names, simple faces, and an image for the back. Hearts and Tablić use it.

| Level  | Has                                                                                                                                                                             |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `core` | The deck (`createPlayingCards`, `suitOf`, `rankOf`), the names (`getCardName`), what a face shows (`getCardMarks`), and the ID of the back image                                |
| `dom`  | `createCard` makes a face as an element or a button, `createCardBack` a back with the image, and `CARD_STYLES` their look, sized by `--card-width`                              |
| `pixi` | `createCardFace` and `createCardBack` draw a card, `FaceCard` is a face with an outline, `CardStack` a back with a number, and `spreadCards` gives the places of cards in a row |

The `dom` and `pixi` levels are libraries of helpers, as [decisions/clients.md](decisions/clients.md) says. They have no hand, no table and no layout: each game decides where its cards are and how a player plays them.

### Board graph

`@boardgame-studio/plugin-board-graph` is for boards made of places and links, such as bases joined by paths, or fronts side by side. A board is plain data:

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

The `core` level answers the questions of a game:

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

Test each board of a game with `findBoardProblems`, so that a mistake in the data never reaches a match.

### PlayCanvas

`@boardgame-studio/plugin-playcanvas` is for clients in 3D with [PlayCanvas](https://playcanvas.com). It has the parts that every table in 3D needs, and no table: the game shapes its own things and decides where they are. Install `playcanvas` beside it, in the version that its `peerDependencies` name.

| Part                                      | What it gives                                                                                                                                                                                                                      |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createStage`                             | A canvas with a sun, soft shadows, light from the sky, and an overlay for things that lie in front of the picture, measured in CSS pixels. It follows the size of its element, and lowers its quality on a device that is too slow |
| `createCamera`                            | Drag, pinch, wheel and keys, with limits, flights, and taps told apart from drags                                                                                                                                                  |
| `stage.motion`                            | Movements that follow the animation speed of the host. They end at once on a hidden page, or when the player prefers less motion, so `reportShown` never waits for a picture that nobody sees                                      |
| `Shaper`                                  | Builds one mesh from many simple shapes with colors in the vertices. A tile with thirty trees is one draw call                                                                                                                     |
| `createPaint`, `createWater`, `createSea` | Materials for these meshes, with wind, water that flows and falls, and an open sea with foam at its coasts                                                                                                                         |
| `loadModel`                               | Loads a `.glb` file from the assets of the game, with its animations                                                                                                                                                               |
| `pick`, `hitLevel`                        | What is under the pointer, without asking the graphics card                                                                                                                                                                        |
| `createAccessLayer`                       | Invisible buttons over the canvas for the keyboard and screen readers                                                                                                                                                              |

```js
import {
  createCamera,
  createPaint,
  createStage,
  Shaper,
} from '@boardgame-studio/plugin-playcanvas/playcanvas';

const stage = await createStage({
  element: host.element,
  getAnimationSpeed: () => host.getAnimationSpeed(),
});
const shaper = new Shaper(Math.random);
shaper.lathe(
  [0, 0, 0],
  [
    { y: 0, radius: 0.4, paint: '#2c5230' },
    { y: 1, radius: 0, paint: '#74a04b' },
  ],
  { sides: 7, sway: 1 },
);
stage.show(shaper.build(stage.app.graphicsDevice), createPaint({ hasWind: true }));
createCamera({ stage, pose: { x: 0, y: 0, z: 0, turn: 0, tilt: 45, distance: 8 } });
```

Call `stop()` of the camera and the stage when the renderer stops. What costs the most is the number of pixels, not the number of triangles: `occlusion` alone doubles the time of a picture on a laptop with a sharp screen, so it is off, and shade is better painted into the colors of a mesh.

### Sound

`@boardgame-studio/plugin-sound` plays the sounds of a game, in a client of any technology. It has no sounds of its own: put your files in the folder of the assets, and name them by their IDs. Use `.mp3` or `.ogg`, as a `.wav` is about ten times larger.

```js
import { createSound } from '@boardgame-studio/plugin-sound/audio';

const sound = createSound(host, {
  // The `type` of an event of the game, and the sound for it.
  effects: {
    CARD_PLAYED: ['sounds/card-1', 'sounds/card-2'],
    TRICK_TAKEN: { files: 'sounds/sweep', volume: 0.6 },
  },
  // What happens to the player who looks.
  moments: { turn: 'sounds/turn', won: { files: 'sounds/won', isImportant: true } },
  music: 'music/table',
});
sound.follow(session);
```

- Silence at the beginning of a recording is skipped.
- Several files take turns, and each repeat has a slightly different pitch, so that a sound does not tire.
- An effect that `isImportant` makes the music quieter while it plays.
- `sound.play('CARD_PLAYED')` plays an effect at another time, such as when the card lands. Leave its name out of the events of the game then, or it plays twice.
- `sound.setMusic('music/end')` fades to another track, and `sound.setMusic(null)` to silence.
- `ambience: 'sounds/sea'` is a sound of the place that loops beside the music. It follows the volume of the effects, and `sound.setAmbience` changes it.
- `await sound.ready` before a long piece of work, such as building a 3D scene. A busy page starts no sound, so the music would wait for the end of it. It takes 0.4 seconds at most.
- Call `sound.stop()` when the renderer stops.

`@boardgame-studio/plugin-tabletop-sounds` has ready sounds by [Kenney](https://kenney.nl), free for any project. List it in `plugins` of `game.json` too, and use its sounds in the same table, beside your own:

```js
import { cards, moments } from '@boardgame-studio/plugin-tabletop-sounds/audio';

createSound(host, {
  effects: { CARD_PLAYED: cards.place, TRICK_TAKEN: 'sounds/my-sweep' },
  moments,
});
```

It has `cards` (`place`, `slide`, `shove`, `fan`, `shuffle`), `dice` (`throwOne`, `throwMany`, `shake`, `grab`), `chips` (`lay`, `stack`, `collide`, `handle`), `pieces` (`place`) and `moments` (`turn`, `won`, `lost`).

The page around the game has the button and the volumes, so a client needs no controls. The plugin is silent until the player has tapped once, because browsers do not allow sound before, and also on a hidden page, after an undo or a jump in a replay, and for the effects of a replay that is faster than 2×. Many people play without sound, so a sound must never be the only sign of something. It follows the events that the player may see, so it cannot tell a secret.

### ISMCTS

`@boardgame-studio/plugin-ismcts` makes a strong computer player for any game that lists its actions. It searches with Information Set Monte Carlo Tree Search: for each simulation, it guesses the hidden parts of the state, plays the match to the end, and learns which of its moves win most.

The game gives the rules and one function, `determinize`, which builds a complete state that fits what the player knows. A good guess uses everything that the view tells, such as cards that are already revealed:

```text
import { defineBots } from '@boardgame-studio/sdk';
import { createSearchBot } from '@boardgame-studio/plugin-ismcts/core';

const model = { game, determinize: (view, playerId, random) => guessState(view, playerId, random) };

export default defineBots([
  { id: 'medium', name: 'Medium', bot: createSearchBot(model, { iterations: 300 }) },
  { id: 'hard', name: 'Hard', bot: createSearchBot(model, { iterations: 1500 }) },
]);
```

Each bot in the list is one choice in each seat of a playtest in the Studio, so levels are bots with different names, such as `Easy` for the game's own greedy player.

- `iterations` is the number of simulations for each move. More is stronger and slower. Choose it so that a move takes at most about two seconds.
- `playout` chooses the moves of the quick matches. A policy that is better than random makes the search stronger with fewer simulations.
- `evaluate` scores a match that is not over after `maxDepth` commands.

The search uses only the random numbers of the player and a fixed number of simulations, never the clock. So it makes the same choice for the same view, and tests stay the same. It thinks in a worker of the page, so it needs no pauses, and it uses no timers, so it runs in the sandbox of a bundle. `searchCommand` takes an `onPause` for a host that wants pauses.
