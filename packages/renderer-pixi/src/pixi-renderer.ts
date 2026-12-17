import {
  layoutScreen,
  type GamePresentationModel,
  type GameRenderer,
  type InteractionIntent,
  type Size,
} from '@boardgame-studio/presentation-contract';
import { fitCamera } from './camera/fit.js';
import { Canvas } from './canvas.js';
import { measureText, type DrawContext } from './draw/style.js';
import { SceneTree } from './scene/scene-tree.js';

export interface PixiRendererOptions {
  /** A CSS font family for all text without its own font. The default is the font of the system. */
  readonly fontFamily?: string;
}

/** Draws presentation models with PixiJS inside an element of the page. */
export class PixiRenderer implements GameRenderer<HTMLElement> {
  readonly #listeners = new Set<(intent: InteractionIntent) => void>();
  #state: 'new' | 'mounted' | 'destroyed' = 'new';
  #mounting: Promise<void> | null = null;
  #canvas: Canvas | null = null;
  readonly #context: DrawContext;
  readonly #tree: SceneTree;
  #model: GamePresentationModel | null = null;
  /** The last reported size, until then the size of the target. */
  #size: Size | null = null;

  constructor({ fontFamily = 'system-ui, sans-serif' }: PixiRendererOptions = {}) {
    this.#context = {
      getTexture: () => null,
      getFontFamily: () => fontFamily,
    };
    this.#tree = new SceneTree(this.#context);
  }

  mount(target: HTMLElement): Promise<void> {
    if (this.#state !== 'new') {
      return Promise.reject(new Error('A renderer can be mounted only once.'));
    }
    this.#state = 'mounted';
    this.#mounting = this.#mount(target);
    return this.#mounting;
  }

  render(model: GamePresentationModel): Promise<void> {
    this.#requireCanvas().setBackground(model.world.background);
    this.#model = model;
    this.#updateTree();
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
    this.#updateTree();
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

  #updateTree(): void {
    if (!this.#model || !this.#canvas) return;
    const places = layoutScreen(this.#model.screen, this.#canvas.size, (node) =>
      measureText(node, this.#context),
    );
    this.#tree.update(this.#model, places);
    const { camera } = this.#model.world;
    const { x, y, scale } = camera
      ? fitCamera(camera, this.#canvas.size)
      : { x: 0, y: 0, scale: 1 };
    this.#tree.world.position.set(x, y);
    this.#tree.world.scale.set(scale);
    this.#canvas.redraw();
  }

  #isDestroyed(): boolean {
    return this.#state === 'destroyed';
  }

  #requireCanvas(): Canvas {
    if (!this.#canvas) throw new Error('The renderer is not mounted.');
    return this.#canvas;
  }
}
