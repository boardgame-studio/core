import { defineRenderer, type BrowserHost } from '@boardgame-studio/renderer-protocol';
// The renderer needs only the types of the core.
import type { Command, Event, State } from 'my-game/rules';
import { createBoard } from './board.js';

/**
 * A client of the game drawn with Pixi, with the helpers of the Pixi kit. It shows what one player
 * may know, and sends the commands that the player chooses. Each client is listed in `clients` in
 * `game.json`, and the first one is the default.
 */
export default defineRenderer<State, Command, Event, BrowserHost>({
  async start(host, session) {
    const board = await createBoard(host, (command) => {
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
    return {
      stop() {
        remove();
        board.stop();
        return Promise.resolve();
      },
    };
  },
});
