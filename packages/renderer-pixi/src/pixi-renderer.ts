import {
  expandModel,
  findNode,
  findOverlayPart,
  isIntentOffered,
  layoutScreen,
  walkNodes,
  type AssetId,
  type GamePresentationModel,
  type GameRenderer,
  type InteractionIntent,
  type PresentationEffect,
  type Size,
} from '@boardgame-studio/presentation-contract';
import { AccessibilityOverlay } from './accessibility/overlay.js';
import { AssetStore } from './assets/asset-store.js';
import { Camera } from './camera/camera.js';
import { Canvas } from './canvas.js';
import { measureText, type DrawContext } from './draw/style.js';
import { EffectPlayer } from './effects/effect-player.js';
import { NodeInput } from './input/node-input.js';
import { PointerInput } from './input/pointer-input.js';
import { LiftLayer } from './scene/lift-layer.js';
import { toScene } from './scene/compare.js';
import { SceneTree } from './scene/scene-tree.js';
import type { RendererStats } from './stats.js';

export interface PixiRendererOptions {
  /** The name of the game for screen readers. The default is "Game". */
  readonly label?: string;
  /** A CSS font family for all text without its own font. The default is the font of the system. */
  readonly fontFamily?: string;
  /** The address of each image and font by its asset ID. Files of another kind are ignored. */
  readonly assets?: Readonly<Record<AssetId, string>>;
  /** How many times faster animations play. The default is 1. */
  readonly animationSpeed?: number;
  /** Shows moves at once. The default is the setting of the player's device. */
  readonly reducedMotion?: boolean;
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
  /** Contains the canvas and the elements above it. */
  readonly #box = document.createElement('div');
  readonly #context: DrawContext;
  readonly #tree: SceneTree;
  readonly #camera = new Camera();
  readonly #lifted = new LiftLayer();
  readonly #nodeInput: NodeInput;
  readonly #effects: EffectPlayer;
  readonly #overlay: AccessibilityOverlay;
  #pointerInput: PointerInput | null = null;
  #model: GamePresentationModel | null = null;
  /** The first visible row of each table, and the first visible child of each overlay. */
  readonly #scroll = new Map<string, number>();
  /** The last reported size, until then the size of the target. */
  #size: Size | null = null;
  #updateTime = 0;

  constructor({
    label = 'Game',
    fontFamily = 'system-ui, sans-serif',
    assets = {},
    animationSpeed = 1,
    reducedMotion,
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
    this.#nodeInput = new NodeInput({
      tree: this.#tree,
      lifted: this.#lifted,
      emit: (intent) => {
        this.#emit(intent);
      },
      onDragStart: () => {
        this.skipEffects();
      },
      setCursor: (cursor) => {
        if (this.#canvas) this.#canvas.element.style.cursor = cursor;
      },
    });
    this.#effects = new EffectPlayer({
      tree: this.#tree,
      lifted: this.#lifted,
      draw: () => {
        this.#canvas?.draw();
      },
      hasReducedMotion: () =>
        reducedMotion ?? matchMedia('(prefers-reduced-motion: reduce)').matches,
    });
    this.#effects.speed = animationSpeed;
    this.#overlay = new AccessibilityOverlay({
      label,
      getBounds: (id) => this.#tree.getBounds(id),
      emit: (intent) => {
        this.#emit(intent);
      },
      showTargets: (ids) => {
        this.#nodeInput.showKeyboardTargets(ids ?? []);
        this.#canvas?.redraw();
      },
      reveal: (point) => {
        this.#moveCamera(() => {
          this.#camera.reveal(point);
        });
      },
      zoom: (key) => {
        this.#moveCamera(() => {
          if (key === '0') this.#camera.fit();
          else this.#camera.zoomBy(key === '+' ? 1.25 : 0.8, this.#camera.middle);
        });
      },
    });
  }

  /** Changes the speed of animations, also of the running one. */
  setAnimationSpeed(speed: number): void {
    this.#effects.speed = speed;
  }

  mount(target: HTMLElement): Promise<void> {
    if (this.#state !== 'new') {
      return Promise.reject(new Error('A renderer can be mounted only once.'));
    }
    this.#state = 'mounted';
    return this.#mount(target);
  }

  render(model: GamePresentationModel, effect: PresentationEffect | null = null): Promise<void> {
    const canvas = this.#requireCanvas();
    const start = performance.now();
    canvas.setBackground(model.world.background);
    // The new model starts from the complete picture of the old one.
    this.#effects.skip();
    const next = effect && toScene(this.#expand(model, canvas.size));
    const preparation = effect && this.#effects.prepare(effect, (id) => !next?.has(id));
    this.#model = model;
    this.#updateTree(preparation?.kept);
    this.#updateTime = performance.now() - start;
    return preparation ? this.#effects.play(preparation) : Promise.resolve();
  }

  skipEffects(): void {
    this.#effects.skip();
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

  /** Says how much work the renderer has, for example to show it during development. */
  getStats(): RendererStats {
    const canvas = this.#requireCanvas();
    return {
      frameTime: canvas.frameTimes.average,
      longestFrameTime: canvas.frameTimes.longest,
      updateTime: this.#updateTime,
      nodeCount: this.#tree.nodeCount,
      textureCount: canvas.textureCount,
    };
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
    this.#pointerInput?.destroy();
    this.#effects.skip();
    // PixiJS starts asynchronously. A canvas that arrives late must not stay.
    const canvas = await this.#starting?.catch(() => null);
    canvas?.destroy();
    this.#overlay.destroy();
    this.#box.remove();
  }

  async #mount(target: HTMLElement): Promise<void> {
    const size = this.#size ?? { width: target.clientWidth, height: target.clientHeight };
    this.#starting = Canvas.create(size);
    const [canvas] = await Promise.all([this.#starting, this.#assets.load()]);
    if (this.#isDestroyed()) return;
    this.#canvas = canvas;
    // The size can change while PixiJS starts.
    if (this.#size && this.#size !== size) canvas.resize(this.#size);
    this.#box.style.cssText = 'position: relative; width: max-content';
    canvas.stage.addChild(this.#tree.world, this.#tree.screen, this.#lifted.container);
    canvas.element.setAttribute('aria-hidden', 'true');
    this.#box.append(canvas.element, this.#overlay.element);
    target.append(this.#box);
    this.#pointerInput = this.#createPointerInput(canvas);
  }

  #createPointerInput(canvas: Canvas): PointerInput {
    const nodes = this.#nodeInput;
    return new PointerInput(canvas.element, {
      hover: (point) => {
        nodes.hover(point);
        canvas.redraw();
      },
      press: (point, tolerance) => {
        const movement = nodes.press(point, tolerance);
        canvas.redraw();
        return movement;
      },
      click: (point, tolerance) => {
        nodes.click(point, tolerance);
        canvas.redraw();
      },
      drag: (point) => {
        nodes.drag(point);
        canvas.redraw();
      },
      drop: (point) => {
        nodes.drop(point);
        canvas.redraw();
      },
      cancel: () => {
        nodes.cancel();
        canvas.redraw();
      },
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

  /** The model can change between an action and its intent, for example during a drag. */
  #emit(intent: InteractionIntent): void {
    const part = intent.type === 'activate' ? findOverlayPart(intent.nodeId) : null;
    if (part?.action === 'dismiss') {
      this.#emit({ type: 'dismiss', nodeId: part.owner });
      return;
    }
    if (part) {
      this.#scrollBy(part.owner, part.action === 'up' ? -1 : 1);
      return;
    }
    if (!this.#model || !isIntentOffered(this.#model, intent)) return;
    for (const listener of [...this.#listeners]) listener(intent);
  }

  /** Scrolls a table by most of its rows, or an overlay by one child. */
  #scrollBy(id: string, direction: -1 | 1): void {
    const node = this.#model && findNode(this.#model, id);
    const step = node?.kind === 'table' ? Math.max(1, (node.maxRows ?? 1) - 1) : 1;
    this.#scroll.set(id, Math.max(0, (this.#scroll.get(id) ?? 0) + direction * step));
    this.#updateTree();
    this.#canvas?.redraw();
  }

  #expand(model: GamePresentationModel, size: Size): GamePresentationModel {
    return expandModel(model, size, (node) => measureText(node, this.#context), this.#scroll);
  }

  #updateTree(kept?: ReadonlySet<string>): void {
    const raw = this.#model;
    const canvas = this.#canvas;
    if (!raw || !canvas) return;
    const ids = new Set(Array.from(walkNodes(raw), ({ id }) => id));
    for (const id of this.#scroll.keys()) if (!ids.has(id)) this.#scroll.delete(id);
    const model = this.#expand(raw, canvas.size);
    const places = layoutScreen(model.screen, canvas.size, (node) =>
      measureText(node, this.#context),
    );
    this.#nodeInput.beforeUpdate();
    this.#tree.update(model, places, kept);
    this.#nodeInput.afterUpdate();
    this.#moveCamera(() => {
      this.#camera.update(model.world.camera ?? null, canvas.size);
    });
    this.#overlay.update(model);
  }

  #moveCamera(move: () => void): void {
    move();
    const { x, y, scale } = this.#camera.view;
    this.#tree.world.position.set(x, y);
    this.#tree.world.scale.set(scale);
    this.#tree.setWorldTextResolution(getTextResolution(scale));
    this.#overlay.place();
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
