import type {
  GamePresentationModel,
  Rectangle,
  ScreenLayout,
} from '@boardgame-studio/presentation-contract';
import { Container } from 'pixi.js';
import type { DrawContext } from '../draw/style.js';
import {
  compareScenes,
  EMPTY_SCENE,
  SCREEN,
  toScene,
  WORLD,
  type ParentId,
  type Scene,
} from './compare.js';
import { NodeView } from './node-view.js';

/** Keeps the display objects equal to the newest model, and touches only what changed. */
export class SceneTree {
  /** The board. The camera moves it. */
  readonly world = new Container({ label: 'world' });
  /** Covers the board, and does not move. */
  readonly screen = new Container({ label: 'screen' });
  readonly #context: DrawContext;
  readonly #views = new Map<string, NodeView>();
  #scene: Scene = EMPTY_SCENE;
  #worldTextResolution = 1;

  constructor(context: DrawContext) {
    this.#context = context;
  }

  getView(id: string): NodeView | null {
    return this.#views.get(id) ?? null;
  }

  /** `places` contains the place of each visible node on the screen. */
  update(model: GamePresentationModel, places: ScreenLayout): void {
    const next = toScene(model);
    const { removed, created, updated, arranged } = compareScenes(this.#scene, next);
    this.#scene = next;

    const old = removed.flatMap((id) => this.getView(id) ?? []);
    for (const id of removed) this.#views.delete(id);
    for (const { node } of created) this.#views.set(node.id, new NodeView(node.id, this.#context));

    const changed = new Set([...created, ...updated].map(({ node }) => node.id));
    for (const [id, { node }] of next) {
      const place = places.get(id);
      // One change can move every node on the screen.
      if (place || changed.has(id)) {
        const view = this.getView(id);
        view?.setTextResolution(place ? window.devicePixelRatio : this.#worldTextResolution);
        view?.update(node, place ? this.#toLocal(id, place, places) : null);
      }
    }

    for (const { parent, children } of arranged) {
      const container = this.#getContainer(parent);
      container?.removeChildren();
      for (const id of children) {
        const view = this.getView(id);
        if (view) container?.addChild(view.root);
      }
    }
    // Last, because children can move from a removed parent to another one.
    for (const view of old) view.destroy();
  }

  /** Draws every node again with the next update. */
  invalidate(): void {
    for (const view of this.#views.values()) view.invalidate();
  }

  /** Sets how many pixels each unit of a text in the world gets. */
  setWorldTextResolution(resolution: number): void {
    if (resolution === this.#worldTextResolution) return;
    this.#worldTextResolution = resolution;
    for (const [id, { parent }] of this.#scene) {
      if (this.#isInWorld(parent)) this.getView(id)?.setTextResolution(resolution);
    }
  }

  #isInWorld(parent: ParentId): boolean {
    if (typeof parent === 'symbol') return parent === WORLD;
    const entry = this.#scene.get(parent);
    return entry !== undefined && this.#isInWorld(entry.parent);
  }

  #toLocal(id: string, place: Rectangle, places: ScreenLayout): Rectangle {
    const parent = this.#scene.get(id)?.parent;
    const corner = typeof parent === 'string' ? places.get(parent) : undefined;
    return { ...place, x: place.x - (corner?.x ?? 0), y: place.y - (corner?.y ?? 0) };
  }

  #getContainer(parent: ParentId): Container | null {
    if (parent === WORLD) return this.world;
    if (parent === SCREEN) return this.screen;
    return this.getView(parent)?.children ?? null;
  }
}
