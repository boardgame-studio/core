import {
  layoutScreen,
  type AssetId,
  type GamePresentationModel,
  type GameRenderer,
  type InteractionIntent,
  type Size,
} from '@boardgame-studio/presentation-contract';
import { AssetStore } from './assets/asset-store.js';
import { Camera } from './camera/camera.js';
import { Canvas } from './canvas.js';
import { measureText, type DrawContext } from './draw/style.js';
import { PointerInput } from './input/pointer-input.js';
import { SceneTree } from './scene/scene-tree.js';

export interface PixiRendererOptions {
  /** A CSS font family for all text without its own font. The default is the font of the system. */
  readonly fontFamily?: string;
  /** The address of each image and font by its asset ID. Files of another kind are ignored. */
  readonly assets?: Readonly<Record<AssetId, string>>;
  /** Called while the assets load, which `mount` waits for. */
  readonly onProgress?: (loaded: number, total: number) => void;
  /** Called for each missing or broken asset. The game continues with a sign in its place. */
  readonly onError?: (error: Error) => void;
}

/** Draws presentation models with PixiJS inside an element of the page. */
export class PixiRenderer implements GameRenderer<HTMLElement> {
  readonly #listeners = new Set<(intent: InteractionIntent) => void>();
  #state: 'new' | 'mounted' | 'destroyed' = 'new';
  readonly #assets: AssetStore;
  #starting: Promise<Canvas> | null = null;
  #destroying: Promise<void> | null = null;
  #canvas: Canvas | null = null;
  readonly #context: DrawContext;
  readonly #tree: SceneTree;
  readonly #camera = new Camera();
  #input: PointerInput | null = null;
  #model: GamePresentationModel | null = null;
  /** The last reported size, until then the size of the target. */
  #size: Size | null = null;

  constructor({
    fontFamily = 'system-ui, sans-serif',
    assets = {},
    onProgress = () => undefined,
    onError = (error) => {
      console.error(error);
    },
  }: PixiRendererOptions = {}) {
    this.#assets = new AssetStore({ urls: assets, onProgress, onError });
    this.#context = {
      getTexture: (asset) => this.#assets.getTexture(asset),
      getFontFamily: (asset) => {
        const own = asset === undefined ? null : this.#assets.getFontFamily(asset);
        return own === null ? fontFamily : `${own}, ${fontFamily}`;
      },
    };
    this.#tree = new SceneTree(this.#context);
  }

  mount(target: HTMLElement): Promise<void> {
    if (this.#state !== 'new') {
      return Promise.reject(new Error('A renderer can be mounted only once.'));
    }
    this.#state = 'mounted';
    return this.#mount(target);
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

  /** Shows the whole board again, for example for a button of the application. */
  showWholeBoard(): void {
    this.#moveCamera(() => {
      this.#camera.fit();
    });
  }

  destroy(): Promise<void> {
    this.#destroying ??= this.#destroy();
    return this.#destroying;
  }

  async #destroy(): Promise<void> {
    this.#state = 'destroyed';
    this.#canvas = null;
    this.#listeners.clear();
    this.#assets.destroy();
    this.#input?.destroy();
    // PixiJS starts asynchronously. A canvas that arrives late must not stay.
    const canvas = await this.#starting?.catch(() => null);
    canvas?.destroy();
  }

  async #mount(target: HTMLElement): Promise<void> {
    const size = this.#size ?? { width: target.clientWidth, height: target.clientHeight };
    this.#starting = Canvas.create(size);
    const [canvas] = await Promise.all([this.#starting, this.#assets.load()]);
    if (this.#isDestroyed()) return;
    this.#canvas = canvas;
    // The size can change while PixiJS starts.
    if (this.#size && this.#size !== size) canvas.resize(this.#size);
    canvas.stage.addChild(this.#tree.world, this.#tree.screen);
    target.append(canvas.element);
    this.#input = new PointerInput(canvas.element, {
      canMove: () => this.#camera.canMove,
      panBy: (x, y) => {
        this.#moveCamera(() => {
          this.#camera.panBy(x, y);
        });
      },
      zoomBy: (factor, around) => {
        this.#moveCamera(() => {
          this.#camera.zoomBy(factor, around);
        });
      },
    });
  }

  #updateTree(): void {
    const model = this.#model;
    const canvas = this.#canvas;
    if (!model || !canvas) return;
    const places = layoutScreen(model.screen, canvas.size, (node) =>
      measureText(node, this.#context),
    );
    this.#tree.update(model, places);
    this.#moveCamera(() => {
      this.#camera.update(model.world.camera ?? null, canvas.size);
    });
  }

  #moveCamera(move: () => void): void {
    move();
    const { x, y, scale } = this.#camera.view;
    this.#tree.world.position.set(x, y);
    this.#tree.world.scale.set(scale);
    this.#tree.setWorldTextResolution(getTextResolution(scale));
    this.#canvas?.redraw();
  }

  #isDestroyed(): boolean {
    return this.#state === 'destroyed';
  }

  #requireCanvas(): Canvas {
    if (!this.#canvas) throw new Error('The renderer is not mounted.');
    return this.#canvas;
  }
}

/** Text needs more pixels when the board is larger. Few steps avoid drawing it again all the time. */
function getTextResolution(scale: number): number {
  return window.devicePixelRatio * 2 ** Math.min(Math.max(Math.ceil(Math.log2(scale)), -2), 3);
}
