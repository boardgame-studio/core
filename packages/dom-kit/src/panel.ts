import { h, toNodes, type Child } from './element.js';

export interface PanelOptions {
  readonly title: string;
  /** Whether the panel starts open. The default is closed. */
  readonly isOpen?: boolean;
  /**
   * A media query, such as `(min-width: 900px)`. While it matches, the panel stays open and cannot
   * be closed.
   */
  readonly keepOpenWhen?: string;
}

export interface Panel {
  readonly element: HTMLDetailsElement;
  /** Replaces what the panel shows. */
  readonly show: (...children: readonly Child[]) => void;
  readonly stop: () => void;
}

/** A panel that opens and closes, for example the gems and cards of a player. */
export function createPanel({ title, isOpen = false, keepOpenWhen }: PanelOptions): Panel {
  const body = h('div', { class: 'bgs-panel-body' });
  const element = h('details', { class: 'bgs-panel', open: isOpen }, h('summary', {}, title), body);
  const query = keepOpenWhen === undefined ? null : matchMedia(keepOpenWhen);
  const update = () => {
    const isPinned = query?.matches ?? false;
    element.classList.toggle('is-pinned', isPinned);
    if (isPinned) element.open = true;
  };
  // A pinned panel opens again at once.
  const handleToggle = () => {
    if (query?.matches && !element.open) element.open = true;
  };
  element.addEventListener('toggle', handleToggle);
  query?.addEventListener('change', update);
  update();
  return {
    element,
    show: (...children) => {
      body.replaceChildren(...toNodes(children));
    },
    stop() {
      element.removeEventListener('toggle', handleToggle);
      query?.removeEventListener('change', update);
    },
  };
}
