import type { GameCommand, GameEvent } from '@boardgame-studio/sdk';
import { addStyles, describeTurn, h } from '@boardgame-studio/renderer-kit-dom';
import {
  defineRenderer,
  type BrowserHost,
  type RendererUpdate,
} from '@boardgame-studio/renderer-protocol';

type Update = RendererUpdate<unknown, GameCommand, GameEvent>;

/** More buttons do not fit on a screen. */
const LIMIT = 12;

const STYLES = `
.bgs-list { box-sizing: border-box; height: 100%; overflow: auto; padding: 16px; display: flex;
  flex-direction: column; gap: 10px; align-items: flex-start; background: #1f2933; color: #f5f7fa;
  font: 16px system-ui, sans-serif; }
.bgs-list h1 { margin: 0; font-size: 22px; }
.bgs-list pre { margin: 0; max-width: 100%; white-space: pre-wrap; overflow-wrap: anywhere;
  color: #cbd2d9; font-size: 12px; }
.bgs-list button { font: inherit; padding: 6px 12px; border-radius: 6px; border: 1px solid #cbd2d9;
  background: #323f4b; color: inherit; cursor: pointer; }
.bgs-list button:disabled { opacity: 0.5; cursor: default; }
.bgs-list [role='alert']:empty { display: none; }
.bgs-list [role='alert'] { margin: 0; color: #ffb4a6; }
`;

/**
 * Makes a game playable that has no client yet. It shows the view of the player as text, and one
 * button for each command.
 */
export const listRenderer = defineRenderer<unknown, GameCommand, GameEvent, BrowserHost>({
  start(host, session) {
    const status = h('h1', {});
    const view = h('pre', {});
    const alert = h('p', { role: 'alert' });
    const commands = h('div', { style: 'display: contents' });
    const root = h(
      'section',
      { class: 'bgs-list', 'aria-label': 'Commands' },
      status,
      alert,
      view,
      commands,
    );
    addStyles(root, STYLES);
    host.element.append(root);
    let isWaiting = false;

    function show(update: Update): void {
      status.textContent = describeTurn(update);
      view.textContent = shorten(JSON.stringify(update.view, null, 1), 600);
      const shown = update.actions.slice(0, LIMIT);
      const rest = update.actions.length - shown.length;
      commands.replaceChildren(
        ...shown.map((command) => {
          const button = h('button', { type: 'button' }, shorten(describe(command), 48));
          button.addEventListener('click', () => {
            if (isWaiting) return;
            isWaiting = true;
            alert.textContent = '';
            for (const other of commands.querySelectorAll('button')) other.disabled = true;
            session.send(command);
          });
          return button;
        }),
        ...(rest > 0 ? [h('p', {}, `and ${String(rest)} more`)] : []),
      );
    }

    let last: Update | null = null;
    const remove = session.onMessage((message) => {
      isWaiting = false;
      if (message.type === 'refused') {
        alert.textContent = message.refusal.message;
        if (last) show(last);
        return;
      }
      last = message;
      alert.textContent = '';
      show(message);
      session.reportShown(message.revision);
    });
    return Promise.resolve({
      stop() {
        remove();
        root.remove();
        return Promise.resolve();
      },
    });
  },
});

function describe({ type, ...details }: GameCommand): string {
  const text = Object.entries(details).map(([name, value]) => `${name} ${JSON.stringify(value)}`);
  return [type, ...text].join(' ');
}

function shorten(text: string, length: number): string {
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
