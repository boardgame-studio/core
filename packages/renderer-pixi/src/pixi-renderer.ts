import type {
  GamePresentationModel,
  GameRenderer,
  InteractionIntent,
  Size,
} from '@boardgame-studio/presentation-contract';
import { Canvas } from './canvas.js';
import { SceneTree } from './scene/scene-tree.js';

/** Draws presentation models with PixiJS inside an element of the page. */
export class PixiRenderer implements GameRenderer<HTMLElement> {
  readonly #listeners = new Set<(intent: InteractionIntent) => void>();
  #state: 'new' | 'mounted' | 'destroyed' = 'new';
  #mounting: Promise<void> | null = null;
  #canvas: Canvas | null = null;
  readonly #tree = new SceneTree();
  /** The last reported size, until then the size of the target. */
  #size: Size | null = null;

  mount(target: HTMLElement): Promise<void> {
    if (this.#state !== 'new') {
      return Promise.reject(new Error('A renderer can be mounted only once.'));
    }
    this.#state = 'mounted';
    this.#mounting = this.#mount(target);
    return this.#mounting;
  }

  render(model: GamePresentationModel): Promise<void> {
    const canvas = this.#requireCanvas();
    canvas.setBackground(model.world.background);
    this.#tree.update(model);
    return Promise.resolve();
  }

  skipEffects(): void {
    // There are no effects yet.
  }

  onIntent(listener: (intent: InteractionIntent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  resize(size: Size): void {
    this.#size = size;
    this.#canvas?.resize(size);
  }

  async destroy(): Promise<void> {
    this.#state = 'destroyed';
    this.#listeners.clear();
    // PixiJS starts asynchronously. A canvas that arrives late must not stay.
    await this.#mounting?.catch(() => undefined);
    this.#canvas?.destroy();
    this.#canvas = null;
  }

  async #mount(target: HTMLElement): Promise<void> {
    const size = this.#size ?? { width: target.clientWidth, height: target.clientHeight };
    const canvas = await Canvas.create(size);
    if (this.#isDestroyed()) {
      canvas.destroy();
      return;
    }
    this.#canvas = canvas;
    // The size can change while PixiJS starts.
    if (this.#size && this.#size !== size) canvas.resize(this.#size);
    canvas.stage.addChild(this.#tree.world, this.#tree.screen);
    target.append(canvas.element);
  }

  #isDestroyed(): boolean {
    return this.#state === 'destroyed';
  }

  #requireCanvas(): Canvas {
    if (!this.#canvas) throw new Error('The renderer is not mounted.');
    return this.#canvas;
  }
}
