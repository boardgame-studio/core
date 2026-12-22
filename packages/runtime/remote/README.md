# @boardgame-studio/runtime-remote

Plays a hosted match in a browser. `connectMatch` gives a game's renderer the same session as a local match, but the match runs on a server, and the messages of the renderer protocol travel over a WebSocket. The renderer needs no change.

```ts
import { connectMatch, showConnection } from '@boardgame-studio/runtime-remote';

const match = connectMatch({
  url: 'wss://example.com/matches/<match>/socket',
  // Your server gives a short-lived ticket for this player and match.
  getTicket: () => fetch('/tickets', { method: 'POST' }).then((response) => response.text()),
});
showConnection(document.querySelector('#connection')!, match);
await renderer.start(host, match.session);
```

- The ticket travels as a subprotocol (`bgs.2, ticket.<ticket>`), never in the URL. `getTicket` is called before every connection.
- After every connection, the server sends the newest update first. A picture without events is complete, so a reconnect restores the right view.
- A lost connection opens again after a wait that doubles, from half a second up to ten. The commands that the server has not answered are sent again with the same IDs, and the server applies each ID once.
- It stops when the server refuses the client (close codes 1003, 1007, 1008, 1009), or when you call `close()`.
- `match.status` and `onStatus` tell where the connection stands. `showConnection` puts it in an element for the player, and `describeConnection` gives the words.

It is part of [Boardgame Studio](https://github.com/boardgame-studio/core), a TypeScript framework for designing board games: rules as code, clients that draw them, and a Studio to play and test them on your own computer. Read more in [PACKAGES.md](https://github.com/boardgame-studio/core/blob/main/docs/PACKAGES.md).

All `@boardgame-studio` packages share one version. Install the same version of each.

MIT licence.
