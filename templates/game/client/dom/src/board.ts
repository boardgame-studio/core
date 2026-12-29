import {
  addStyles,
  createAnnouncer,
  createImage,
  describeTurn,
  h,
  KIT_STYLES,
} from '@boardgame-studio/renderer-kit-dom';
import type { BrowserHost, HostMessage, RendererUpdate } from '@boardgame-studio/renderer-protocol';
import type { Command, Event, State } from 'my-game/rules';

type Update = RendererUpdate<State, Command, Event>;

/** How long the die rolls, at the normal speed. */
const DURATION = 300;

const STYLES = `
.pig { display: grid; gap: 16px; justify-items: center; padding: 16px; font: 16px system-ui, sans-serif;
  color: #f5f7fa; background: #3b2f4a; height: 100%; overflow: auto; align-content: start;
  box-sizing: border-box; }
.pig-status { margin: 0; font-size: 24px; font-weight: 700; text-align: center; }
.pig-alert { margin: 0; color: #ffb4a9; }
.pig-alert:empty { display: none; }
.pig-die { width: 140px; height: 140px; }
.pig-die img { width: 100%; height: 100%; }
.pig-risk { margin: 0; font-size: 22px; }
.pig-players { display: flex; flex-wrap: wrap; gap: 8px 20px; justify-content: center; margin: 0;
  padding: 0; list-style: none; font-size: 18px; }
.pig-players [aria-current='true'] { color: #f7c948; font-weight: 700; }
.pig-actions { display: flex; gap: 12px; }
.pig-actions button { min-width: 120px; min-height: 44px; font: inherit; font-weight: 700;
  border-radius: 8px; border: 2px solid #f5f7fa; background: transparent; color: inherit; cursor: pointer; }
.pig-actions button.primary { background: #f7c948; border-color: #f7c948; color: #1f2430; }
.pig-actions button:disabled { opacity: 0.4; cursor: default; }
`;

export interface Board {
  /** Shows a message of the core. Resolves with the revision when it is shown. */
  readonly receive: (message: HostMessage<State, Command, Event>) => Promise<number | null>;
  readonly stop: () => void;
}

/** The board of one player: whose turn it is, the die, the points at risk, the scores and two buttons. */
export function createBoard(host: BrowserHost, send: (command: Command) => void): Board {
  const status = h('p', { class: 'pig-status' });
  const alert = h('p', { class: 'pig-alert', role: 'alert' });
  const die = h('div', { class: 'pig-die', role: 'img' });
  const risk = h('p', { class: 'pig-risk' });
  const players = h('ul', { class: 'pig-players', 'aria-label': 'Players' });
  const roll = h(
    'button',
    { type: 'button', class: 'primary', onclick: () => sendOnce('ROLL') },
    'Roll',
  );
  const keep = h('button', { type: 'button', onclick: () => sendOnce('HOLD') });
  const announcer = createAnnouncer();
  const root = h(
    'div',
    { class: 'pig', role: 'region', 'aria-label': host.label },
    status,
    alert,
    die,
    risk,
    players,
    h('div', { class: 'pig-actions' }, roll, keep),
    announcer.element,
  );
  addStyles(root, KIT_STYLES + STYLES);
  host.element.append(root);

  let update: Update | null = null;
  let isWaiting = false;
  const nameOf = (id: string) => update?.names[id] ?? id;

  /** Sends a command once: the buttons wait for the answer of the core. */
  function sendOnce(type: Command['type']): void {
    const command = update?.actions.find((action) => action.type === type);
    if (!command || isWaiting) return;
    isWaiting = true;
    alert.textContent = '';
    send(command);
    render();
  }

  /** Whose turn it is, with the name, or how the match ended. */
  function describeStatus(current: Update): string {
    const isOwnTurn = !current.result && current.activePlayers.includes(current.playerId);
    return isOwnTurn ? `Your turn, ${nameOf(current.playerId)}.` : describeTurn(current);
  }

  function render(): void {
    const current = update;
    if (!current) return;
    const { view, actions } = current;
    status.textContent = describeStatus(current);
    const value = view.lastRoll ?? 6;
    die.replaceChildren(createImage(host.assets, `die-${String(value)}`, { alt: '' }));
    die.setAttribute(
      'aria-label',
      view.lastRoll === null ? 'The die' : `The die shows ${String(view.lastRoll)}`,
    );
    risk.textContent = `${String(view.atRisk)} points at risk`;
    players.replaceChildren(
      ...Object.entries(view.scores).map(([id, score]) =>
        h(
          'li',
          { 'aria-current': current.activePlayers.includes(id) ? 'true' : null },
          `${nameOf(id)}${id === current.playerId ? ' (you)' : ''}: ${String(score)}`,
        ),
      ),
    );
    const can = (type: Command['type']) =>
      !isWaiting && actions.some((action) => action.type === type);
    roll.disabled = !can('ROLL');
    keep.disabled = !can('HOLD');
    keep.textContent = `Keep ${String(view.atRisk)}`;
  }

  /** What happened, in words, for screen readers. */
  function describeEvent(event: Event): string {
    return event.type === 'DIE_ROLLED'
      ? `${nameOf(event.playerId)} rolled a ${String(event.value)}`
      : `${nameOf(event.playerId)} kept ${String(event.points)} points`;
  }

  return {
    async receive(message) {
      if (message.type === 'refused') {
        isWaiting = false;
        alert.textContent = message.refusal.message;
        render();
        return null;
      }
      const isFirst = update === null;
      update = message;
      isWaiting = false;
      alert.textContent = '';
      const said = message.events.map(describeEvent);
      if (message.result) said.push(describeTurn(message));
      if (said.length > 0) announcer.announce(said.join('. '));
      render();
      // After a jump, as in a replay, nothing moves: the board is simply as it is.
      const rolled = message.events.some(({ type }) => type === 'DIE_ROLLED');
      if (!isFirst && rolled && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const duration = DURATION / Math.max(host.getAnimationSpeed(), 0.1);
        const animation = die.animate(
          [{ transform: 'rotate(-180deg) scale(0.6)' }, { transform: 'none' }],
          { duration, easing: 'ease-out' },
        );
        await animation.finished.catch(() => undefined);
      }
      return message.revision;
    },
    stop() {
      root.remove();
    },
  };
}
