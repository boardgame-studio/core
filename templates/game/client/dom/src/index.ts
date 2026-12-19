import { defineRenderer, type BrowserHost } from '@boardgame-studio/renderer-protocol';
// The renderer needs only the types of the core.
import type { Command, Event, State } from 'my-game/rules';
import { createBoard } from './board.js';

/**
 * The renderer of the game, written by hand with the DOM kit. It shows what one player may know, and
 * sends the commands that the player chooses. A game can have several renderers: each one is listed
 * in `renderers` in `game.json`, and the first one is the default.
 */
export default defineRenderer<State, Command, Event, BrowserHost>({
  start(host, session) {
    const board = createBoard(host, (command) => {
      session.send(command);
    });
    const remove = session.onMessage((message) => {
      board.receive(message).then(
        (revision) => {
          if (revision !== null) session.reportShown(revision);
        },
        (error: unknown) => {
          host.reportError(error);
        },
      );
    });
    return Promise.resolve({
      stop() {
        remove();
        board.stop();
        return Promise.resolve();
      },
    });
  },
});
