import {
  isIntentOffered,
  scheduleEffects,
  type GamePresentationModel,
  type GameRenderer,
  type InteractionIntent,
  type PresentationEffect,
  type SceneNode,
  type Size,
} from '@boardgame-studio/presentation-contract';

/**
 * Shows a model as nested boxes with names, without places and colors.
 *
 * It exists to prove that a game needs no special renderer, and to test a game or a runtime without
 * a graphics card. To drag a node, click it and then its target.
 */
export class MockRenderer implements GameRenderer<HTMLElement> {
  readonly #root = document.createElement('div');
  readonly #listeners = new Set<(intent: InteractionIntent) => void>();
  #state: 'new' | 'mounted' | 'destroyed' = 'new';
  #model: GamePresentationModel | null = null;
  #dragged: string | null = null;
  #endAnimation: (() => void) | null = null;

  mount(target: HTMLElement): Promise<void> {
    if (this.#state !== 'new') return Promise.reject(new Error('Mount a renderer only once.'));
    this.#state = 'mounted';
    if (this.#root.style.width === '') {
      this.resize({ width: target.clientWidth, height: target.clientHeight });
    }
    this.#root.style.overflow = 'auto';
    this.#root.addEventListener('click', this.#click);
    target.append(this.#root);
    return Promise.resolve();
  }

  render(model: GamePresentationModel, effect: PresentationEffect | null = null): Promise<void> {
    if (this.#state !== 'mounted') throw new Error('The renderer is not mounted.');
    this.skipEffects();
    this.#model = model;
    this.#dragged = null;
    this.#root.replaceChildren(...createAll([...model.screen.panels, ...model.world.children]));
    if (!effect) return Promise.resolve();

    const { effects, duration } = scheduleEffects(effect);
    for (const { effect: current } of effects) {
      const element = this.#find(current.nodeId);
      if (element) element.dataset.effect = current.kind;
    }
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.skipEffects();
      }, duration);
      this.#endAnimation = () => {
        clearTimeout(timer);
        for (const element of this.#root.querySelectorAll('[data-effect]')) {
          element.removeAttribute('data-effect');
        }
        resolve();
      };
    });
  }

  skipEffects(): void {
    const end = this.#endAnimation;
    this.#endAnimation = null;
    end?.();
  }

  onIntent(listener: (intent: InteractionIntent) => void): () => void {
    // A new function, so that the same listener can be added twice.
    const entry = (intent: InteractionIntent) => {
      listener(intent);
    };
    this.#listeners.add(entry);
    return () => {
      this.#listeners.delete(entry);
    };
  }

  resize({ width, height }: Size): void {
    this.#root.style.width = `${width}px`;
    this.#root.style.height = `${height}px`;
  }

  destroy(): Promise<void> {
    this.#state = 'destroyed';
    this.skipEffects();
    this.#root.remove();
    this.#listeners.clear();
    return Promise.resolve();
  }

  #find(id: string): HTMLElement | null {
    return this.#root.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);
  }

  readonly #click = (event: MouseEvent): void => {
    const path = event.composedPath().filter((item) => item instanceof HTMLElement);
    const ids = path.flatMap(({ dataset }) => dataset.node ?? []);
    const dragged = this.#dragged;
    this.#dragged = null;
    if (dragged !== null) {
      for (const targetId of ids) {
        if (this.#emit({ type: 'drag-end', nodeId: dragged, targetId })) return;
      }
      return;
    }
    for (const nodeId of ids) {
      if (this.#emit({ type: 'activate', nodeId }) || this.#emit({ type: 'select', nodeId }))
        return;
    }
    this.#dragged = ids[0] ?? null;
  };

  /** Returns `false` when the model does not offer the intent. */
  #emit(intent: InteractionIntent): boolean {
    if (!this.#model || !isIntentOffered(this.#model, intent)) return false;
    for (const listener of [...this.#listeners]) listener(intent);
    return true;
  }
}

function createAll(nodes: readonly SceneNode[]): HTMLElement[] {
  return nodes.filter(({ visible }) => visible !== false).map(createElement);
}

function createElement(node: SceneNode): HTMLElement {
  const element = document.createElement('div');
  element.dataset.node = node.id;
  element.dataset.kind = node.kind;
  element.style.cssText = 'border: 1px solid; margin: 2px; padding: 2px';
  element.append('text' in node ? node.text : (node.label ?? ''));
  if (node.interaction) element.style.fontWeight = node.interaction.disabled ? 'normal' : 'bold';
  if (node.interaction?.select?.selected) element.style.borderStyle = 'double';
  if ('children' in node) element.append(...createAll(node.children));
  return element;
}
