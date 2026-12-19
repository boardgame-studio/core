# Presentation contract

This guide is for two readers. Authors of games learn how to draw a game. Authors of renderers learn what a renderer must do. [ADR 3](ADR/0003-renderer-boundary.md) explains why the two never meet.

## The idea

A game never draws. Its **adapter** builds a **model**: plain JSON data that describes the picture one player sees. A **renderer** shows the model and reports **intents**, such as "the player activated cell 4". The adapter turns an intent into a command.

```text
view ──► adapter ──► model ──► renderer
command ◄── adapter ◄── intent ◄──┘
```

Two packages belong to this:

- `@boardgame-studio/presentation-contract` describes models, intents, and effects. It knows nothing about games.
- `@boardgame-studio/presentation-sdk` describes adapters, and contains helpers for them.

## The model

A model has two parts:

- `world` is the board and everything on it. The player can move and zoom it with the camera.
- `screen` holds hands, scores, and controls. They keep their place when the camera moves.

A model describes the picture **after** all animations. A renderer that gets only the newest model shows the correct picture.

### Nodes

| Node        | Shows                                                            | In     |
| ----------- | ---------------------------------------------------------------- | ------ |
| `group`     | Several nodes that move, turn, and scale together                | world  |
| `sprite`    | An image                                                         | both   |
| `shape`     | A rectangle, a circle, or a polygon                              | both   |
| `text`      | Text, on several lines when it has a `maxWidth`                  | both   |
| `button`    | A control with a text. The renderer decides how it looks         | both   |
| `card`      | A card with two sides. `face: null` means that it is face down   | both   |
| `container` | A row, a column, or an `absolute` area that arranges other nodes | screen |
| `table`     | Rows and columns of text and small icons, such as scores         | screen |

- In the world, `x` and `y` are the center of a node, measured from its parent.
- Rotation is in degrees, clockwise.
- `layer` decides what covers what among siblings. In the same layer, later nodes cover earlier ones.
- Colors have the form `#rrggbb`.
- A node that players can use needs a `label`, unless it shows a text. Screen readers use it.

### Stable IDs

Every node has an ID that is unique in the whole model. The same thing keeps its ID in later models. The renderer needs this to update, move, and animate it.

**An ID must never reveal a secret.** Every player can read it. For example, name a face-down card by its place, not by its value. A card that returns to the deck needs a new ID after the next deal, or else a player could follow it.

### Assets

An asset ID is the path of a file in the `assets` folder of the game, without the ending. For example, `assets/cards/back.svg` is `cards/back`. `findAssets` from the Game SDK lists them. An asset of a [plugin](PLUGINS.md) also has the ID of the plugin, such as `playing-cards:card-back`. An asset ID must not reveal a secret either.

A renderer shows a sign in place of a missing image, and the game continues.

### Places on the board

Rules know only logical places, such as a row and a column. A layout turns them into positions:

- `createSquareLayout` for cells in a grid
- `createGraphLayout` for named points, such as cities on a map
- `createFreeformLayout` for things with their own place and rotation

`bounds` of a layout fits into `camera.bounds`.

### Places on the screen

A panel is a container with an `anchor`, such as `bottom`. Containers arrange their children, so a game does not calculate pixels. In a row or a column, `x` and `y` move a child away from its place, for example to lift a marked card. With `overlap`, children cover each other when there is not enough room.

`getScreenSize` tells `compact` and `wide` screens apart.

### Tables

A `table` has `columns` with a `title`, and `rows` with one cell for each column. A cell is a text, or `{ icon, text, color }`. Each column is as wide as its widest cell. The first column is aligned to the left and the others to the right, unless a column says otherwise.

- `highlight` marks a row, such as the current player or the winner.
- `bold` shows a total.
- With `maxRows`, the table shows that many rows at once, with buttons that scroll it. The header stays in place.

### Drawers and dialogs

`screen.overlays` holds what covers the rest of the screen until the player closes it:

- A `drawer` slides in from an edge, `right` by default. It is as high as the screen, and the board stays usable.
- A `dialog` sits in the middle and dims everything behind it. Nothing behind it can be used.

An overlay has a `title` and `children`, which are ordinary nodes of the screen, from top to bottom. The renderer adds the title, a close button and, when the content does not fit, buttons that scroll it.

The game decides when an overlay is open. Usually a button sets a flag in the adapter's interaction, the next model contains the overlay, and the `dismiss` intent clears the flag again:

```text
buildScene(input) {
  const overlays = input.interaction.showResults ? [resultsDrawer(input.view)] : [];
  return { world, screen: { panels, overlays } };
}
mapIntent(intent, input) {
  if (intent.type === 'dismiss') return { interaction: { ...input.interaction, showResults: false } };
  // ...
}
```

`dismissible: false` hides the close button. Then the game must offer another way out.

## Intents

An `interaction` on a node says what the player can do with it:

| Interaction | Meaning                                       | Intent     |
| ----------- | --------------------------------------------- | ---------- |
| `activate`  | The node reacts like a button                 | `activate` |
| `select`    | The node can be marked                        | `select`   |
| `drag`      | The node can be moved to one of its `targets` | `drag-end` |

A node has `activate` or `select`, but not both, because both use a click. Each can be combined with `drag`.

A `group` with an interaction is used as one thing, such as a card made of a frame, texts and icons. The whole box around its children reacts, also between them. A `sprite` and a `card` can have an `outline`, for example to show that they are marked.

An open overlay can be closed, unless it has `dismissible: false`. Closing it is the `dismiss` intent, with the ID of the overlay.

`disabled` shows that an action exists, but is not possible now.

The renderer never changes the picture because of an intent. A node is marked only when the next model says so.

## Effects

An effect is an animation from the previous model to the new one: `move`, `fade`, `flip`, `highlight`, and `wait`, combined with `sequence`, `parallel`, and `stagger`. Every effect ends with the picture of the new model. Renderers can skip effects at any time.

An effect can name nodes of both models. For example, a captured piece is only in the previous one.

## Write an adapter

This adapter is for a game in which players take coins from a pile.

```ts
import type { PlayerId } from '@boardgame-studio/game-sdk';
import { describeStatus, type GamePresentationAdapter } from '@boardgame-studio/presentation-sdk';

interface View {
  readonly coins: number;
}
interface Command {
  readonly type: 'TAKE';
  readonly count: number;
}
interface Taken {
  readonly type: 'TAKEN';
  readonly playerId: PlayerId;
  readonly count: number;
}

const adapter: GamePresentationAdapter<View, Command, Taken, null> = {
  initialInteraction: null,

  buildScene: (input) => ({
    world: {
      camera: { bounds: { x: -150, y: -40, width: 300, height: 80 } },
      children: Array.from({ length: input.view.coins }, (_item, index) => ({
        kind: 'shape',
        id: `coin-${index}`,
        x: index * 30 - 135,
        form: { type: 'circle', radius: 12 },
        fill: '#f7c948',
      })),
    },
    screen: {
      panels: [
        {
          kind: 'container',
          id: 'controls',
          layout: 'row',
          anchor: 'bottom',
          margin: 16,
          gap: 8,
          children: [
            {
              kind: 'text',
              id: 'status',
              text: describeStatus(input),
              size: 20,
              color: '#f5f7fa',
            },
            ...input.actions.map(
              ({ count }) =>
                ({
                  kind: 'button',
                  id: `take-${count}`,
                  text: `Take ${count}`,
                  interaction: { activate: true },
                }) as const,
            ),
          ],
        },
      ],
    },
  }),

  mapIntent: ({ nodeId }, { actions }) => {
    const command = actions.find(({ count }) => nodeId === `take-${count}`);
    return command ? { command } : null;
  },

  mapEvents: (events, { input }) => ({
    kind: 'parallel',
    effects: events.flatMap(({ count }) =>
      Array.from(
        { length: count },
        (_item, index) => ({ kind: 'fade', nodeId: `coin-${input.view.coins + index}` }) as const,
      ),
    ),
  }),
};

export default adapter;
```

- Use `actions` to decide what is interactive. Then the adapter needs no rules of its own.
- For a choice with several steps, keep the marked things in `interaction`. [Hearts](../packages/game-examples/hearts/src/presentation/index.ts) marks three cards before it sends a command.
- When players act at the same time, write `updateInteraction`. Without it, every change of the match resets the choice.
- All functions are pure, and they receive only what the player may see.

The words for the log of moves are not part of the adapter, because every renderer needs them. The rules export them as `describeEvent(event, { playerId, names })`, next to the default export of the game. It gives one sentence, such as "Ana played Escort face up in Sky". It receives the player's own version of the event, so it cannot tell a secret. Without it, the Studio uses `describeEventByDefault` from the SDK, which turns `{ type: 'MARK_PLACED', playerId: 'ana' }` into "Ana: mark placed".

An adapter becomes a renderer of the protocol in [ADR 8](ADR/0008-renderer-owns-experience.md) through `createSceneRenderer(adapter)` from `@boardgame-studio/scene-renderer`. The Studio does that for a presentation module whose default export is an adapter. A renderer from `defineRenderer` needs no adapter at all.

`checkPresentation(game, adapter)` from the test kit plays complete matches through the adapter. It finds illegal commands, dead ends, animations that do not fit, and secrets in the picture.

## Write a renderer

A renderer implements `GameRenderer`. It imports only the contract, never a game or the SDK.

- `render` shows any model, also without the ones before it.
- Report only intents that the shown model offers. `isIntentOffered` checks this.
- `expandModel` turns tables and overlays into containers, texts and buttons, so that a renderer draws only the basic nodes. Its parts have IDs with `~`, which games cannot use. `findOverlayPart` says what such a part does: a close button reports `dismiss`, and the scroll buttons change the scroll position that the renderer keeps.
- `layoutScreen` places everything on the screen. You provide a function that measures text.
- `scheduleEffects` turns an effect into a flat list with start times.
- After `destroy`, nothing stays behind.

`conformanceChecks` from `@boardgame-studio/renderer-testkit` are the checks that every renderer must pass. They need a browser, but no special test framework. You tell them how a player clicks and drags in your renderer. `MockRenderer` in the same package is the smallest complete example: it shows nested boxes instead of a picture.

The [fixtures](../packages/presentation-contract/fixtures) are examples to test with. `all-nodes.json` contains every node, interaction, and effect. The others come from the reference games.

To update the fixtures after a change of the contract or of a game, run `pnpm test fixtures -u`, and review the difference.
