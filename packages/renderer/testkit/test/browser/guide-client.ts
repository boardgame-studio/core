import type { Command, MarkPlaced, View } from '@boardgame-studio/core-test-games/marks';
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
