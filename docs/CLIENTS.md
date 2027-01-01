# Clients

A client shows a match to one player, and sends that player's moves. It decides how the game looks, how the player acts, and what stays on the screen. It can be a page in the browser, a drawing with Pixi, or a program in a terminal. [decisions/clients.md](decisions/clients.md) explains the boundary.

A client is a renderer of the renderer protocol. It needs no rules: the core of the game checks every move, and tells the client what the player may do. So a client can be written by somebody who knows only the types of the core.

## What a client gets

A client never sees the state of the game. After every change, it gets an **update** for its player:

| Field           | What it holds                                                             |
| --------------- | ------------------------------------------------------------------------- |
| `playerId`      | The player who looks                                                      |
| `revision`      | The number of the change. A move for an older revision is refused         |
| `view`          | What `getPlayerView` of the game returns for this player                  |
| `actions`       | The moves that this player may send now. It is empty when they cannot act |
| `events`        | What happened since the last update, as this player may know it           |
| `activePlayers` | The players who may act now                                               |
| `result`        | The result of a finished match, or `null`                                 |
| `names`         | The name to show for each player                                          |
| `colors`        | The color of each player's pieces, when the game has colors               |
| `remainingMs`   | How many milliseconds the active players have left, or `null`             |
| `commandId`     | The ID of this player's move that made this revision, or `null`           |
| `lesson`        | What the player reads now, only in a [tutorial](#in-a-tutorial)           |

`colors` has an `id`, a `name` and a `value` such as `#1e88e5` for each player, from `colors` in `game.json` ([GAME_FOLDER.md](GAME_FOLDER.md#colors-of-the-pieces)). It is missing when the game has none, and a test can leave it out, so keep a color of your own for that. A color alone is not enough to tell the players apart: also show the name or a shape.

`remainingMs` is measured when the host sends the update. For a clock, add it to the time of the device when the update arrives, so the clocks of different devices never matter.

When the core does not accept a move, the client gets a **refusal** instead, with the ID of the move, the move, and a message that it may show. The match did not change.

**Every update is a snapshot.** It is enough to draw the whole picture, and the picture must be the same with `events: []`. `events` only say what happened since the update before, so that a client can animate it, or announce it to a screen reader. A host may skip revisions, send one twice, or start with any revision, as a replay and a reconnecting device do. The protocol is version 2 ([decisions/clients.md](decisions/clients.md)), and the Studio refuses a client of version 1.

## What a client sends

A client has a **session** with the newest update and three functions:

- `onMessage(listener)` calls the listener for every update and refusal. A listener that comes late gets the newest update at once.
- `send(command)` sends a move for the newest update, and returns its ID. Send only moves from `actions`. The core checks them anyway, and a move that arrives twice with the same ID runs once.
- `pending` lists the IDs of the moves that the host has not answered yet, oldest first. A client can show them as "sent, waiting". A move is answered by a refusal that names it, by an update that names it, or by an update for a later revision. Locally the list is empty again at once.
- `reportShown(revision)` says that the picture of a revision is complete, animations included. Report every update. A computer player waits for it, so that the player sees each move, and a client that never reports slows the match down to a time limit.

## In a tutorial

A game can have a [tutorial](TEACHING.md#a-tutorial). A client needs nothing for it: `actions` has only the moves that fit the lesson, and the host shows the text. So a client that shows which moves are possible, and takes them from `actions`, teaches well at once.

A client can also show the lesson itself, for example next to the piece that it is about. It then sets `showsLessons: true` in `defineRenderer`, and the host leaves its own text out. `lesson` has a `step` and the number of `steps`, a `title`, a `text`, and `isOver` at the end of the match. It can have `hints`: texts for moments that only the client knows, such as a tile that is chosen but not placed. The author of the tutorial and the client agree on their names.

## The host

The host is the place where the client shows the match. `start(host, session)` receives it, and returns the client when it runs. `stop()` must remove everything that the client made.

A client in the **browser** gets a `BrowserHost`:

- `element` is where it draws. It fills the element, and follows its size.
- `label` is the name of the game, for screen readers.
- `assets` has the address of each image and sound of the game, by its ID.
- `getAnimationSpeed()` is 1 normally, and more in a fast replay.
- `sound` has what the player wants to hear: `volumes.effects` and `volumes.music`, from 0 (off) to 1, and `onChange(listener)`. The page around the game has the controls, so a client needs none. They appear when a client listens.
- `reportNotice(message)` tells the developer something, such as an image that is missing. `reportError(error)` reports a bug, and stops the match.

A client in a **terminal** gets a `TerminalHost`: `write(text)` writes text, `readLine()` waits for the next line that the player types, and `columns` is the width of the terminal. It has the same `reportNotice` and `reportError`.

## A whole client for Tic-tac-toe

The view of Tic-tac-toe has the players, the board of nine cells, the active player, and the winning line. A move is `{ type: 'PLACE_MARK', cell }`. This client shows nine buttons and a line of status, with no library:

```ts client/dom/src/index.ts
import type { Command, MarkPlaced, View } from 'tic-tac-toe/rules';
import {
  defineRenderer,
  type BrowserHost,
  type RendererUpdate,
} from '@boardgame-studio/renderer-protocol';

type Update = RendererUpdate<View, Command, MarkPlaced>;

/** Tic-tac-toe as nine buttons and a line of status, written without a library. */
export default defineRenderer<View, Command, MarkPlaced, BrowserHost>({
  start(host, session) {
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    const grid = document.createElement('div');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', host.label);
    grid.style.cssText = 'display: grid; grid-template-columns: repeat(3, 4rem); gap: 0.25rem';

    const cells = Array.from({ length: 9 }, (_, cell) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.style.cssText = 'height: 4rem; font-size: 2rem';
      button.addEventListener('click', () => {
        // The newest update lists the commands that the player may send. The core checks them again.
        const command = session.update?.actions.find((action) => action.cell === cell);
        if (command) session.send(command);
      });
      grid.append(button);
      return button;
    });
    host.element.append(status, grid);

    function show({ view, actions, playerId, names, result }: Update): void {
      const markOf = (owner: string) => (view.players.indexOf(owner) === 0 ? 'X' : 'O');
      const nameOf = (id: string | null | undefined) => (id ? (names[id] ?? id) : '');
      cells.forEach((button, cell) => {
        const owner = view.board[cell];
        button.textContent = owner ? markOf(owner) : '';
        button.disabled = !actions.some((action) => action.cell === cell);
        button.setAttribute(
          'aria-label',
          `Cell ${String(cell + 1)}: ${owner ? markOf(owner) : 'free'}`,
        );
      });
      if (result) {
        const [winner] = result.winners;
        status.textContent =
          winner === undefined
            ? 'A draw.'
            : winner === playerId
              ? 'You win!'
              : `${nameOf(winner)} wins.`;
      } else if (actions.length > 0) {
        status.textContent = `Your turn. You play ${markOf(playerId)}.`;
      } else {
        status.textContent = `${nameOf(view.activePlayer)} plays.`;
      }
    }

    const remove = session.onMessage((message) => {
      if (message.type === 'refused') {
        status.textContent = message.refusal.message;
        return;
      }
      show(message);
      // Nothing moves, so the picture is complete at once.
      session.reportShown(message.revision);
    });

    return Promise.resolve({
      stop() {
        remove();
        status.remove();
        grid.remove();
        return Promise.resolve();
      },
    });
  },
});
```

Save it as `client/dom/src/index.ts`, and the Studio offers it in the form for a new match. Every folder in `client` with a `src/index.ts` is a client, besides `shared` and `assets`.

A client can also be an npm package, installed with `pnpm add`. Then list the clients in `game.json`:

````json
"clients": [{ "name": "Plain", "kind": "browser", "package": "tic-tac-toe-plain" }]
``` A client of kind `terminal` runs with `bgs play`. [STUDIO.md](STUDIO.md) and [CLI.md](CLI.md#play-in-the-terminal) explain them.

## What a good client does

- **Draw from the view.** Keep no state of the game besides the newest update. A new update replaces an animation that still runs.
- **Offer only the moves in `actions`.** The rules decide what is legal, so the client does not repeat them.
- **Scroll by itself.** The host gives the client an element of a fixed size, which can be as small as a phone, and cuts off what is larger. So the outermost element of a client in HTML has `height: 100%` and `overflow: auto`, unless everything always fits.
- **Report each update as shown** when its animations end, also when it shows nothing new.
- **Show refusals and the result.** A refusal is safe to show to the player who sent the move.
- **Work with the keys and a screen reader.** [ACCESSIBILITY.md](ACCESSIBILITY.md) lists what a client must do.
- **Clean up in `stop()`.** The Studio starts and stops clients, for example when the player changes the client during a match.

## Libraries

A client may use any library. Three optional kits have parts that clients often need, and nothing about a game:

- `renderer-kit-dom`: elements, styles, images by asset ID, panels, drag and drop, and announcements for screen readers.
- `renderer-kit-pixi`: starting Pixi in the element, the size of the screen, assets, a camera, input, a hidden list for screen readers, and tweens that end in a promise.
- `renderer-kit-terminal`: a numbered list of answers, questions that ask again, wrapped text and tables.

Each kit also re-exports `describeTurn` from `renderer-protocol`. It says whose turn it is, or how the match ended, in the same words in every client.

Plugins can add parts for their game elements, such as playing cards, in their `dom` and `pixi` levels. For 3D there is the [PlayCanvas plugin](PLUGINS.md#playcanvas). A game can share code between its own clients in `client/shared`. [decisions/clients.md](decisions/clients.md) explains why there is no toolkit that draws a whole game.

## Tests without the rules

`@boardgame-studio/renderer-testkit` starts a client without the rest of the platform. The test sends updates, and reads what the client shows and sends:

```js
const harness = await startRenderer(renderer);
await harness.update({ playerId: 'ana', view, actions, activePlayers: ['ana'] });
await page.getByRole('button', { name: 'Cell 5: free' }).click();
expect(await harness.nextCommand()).toEqual({ type: 'PLACE_MARK', cell: 4 });
````

`startTerminalRenderer` does the same for a terminal client: `type(line)` types a line, and `output` holds what the client wrote. `checkRenderer` and `checkTerminalRenderer` run the checks of the protocol for a list of updates: every update is reported as shown, and the client survives a refused move and a jump back. `checkRenderer` also shows the last update with events again without them, and fails when the text of the picture differs. Announcements for screen readers (`aria-live`) may differ.

`checkPhone` checks that a client in HTML fits a phone of 360 × 640 pixels: nothing goes over the side, scrolling reaches every text and button, and each button is at least 44 × 44 pixels. Give it views with much on the table, such as from late in a match, and one with the result:

```js
await page.viewport(360, 640);
await checkPhone(renderer, [{ playerId: 'ana', view, actions }]);
```

Setting only the size of the page does not test a phone: `startRenderer` draws in an element of 1000 × 700, unless the test gives it another one.

Updates can come from a match that was saved in the Studio. `getPlayerUpdates` of `@boardgame-studio/core-testkit` turns a saved match into the updates that one player gets, revision by revision. So a client can be tested with real matches, message by message:

```js
await checkRenderer(renderer, getPlayerUpdates(game, savedMatch, 'ana'));
```

The client of this page has such tests in [the renderer testkit](../packages/renderer/testkit/test/browser/guide.test.ts), which also check that this page shows its code.
