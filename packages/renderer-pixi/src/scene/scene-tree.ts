import type { GamePresentationModel } from '@boardgame-studio/presentation-contract';
import { Container } from 'pixi.js';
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
  readonly #views = new Map<string, NodeView>();
  #scene: Scene = EMPTY_SCENE;

  getView(id: string): NodeView | null {
    return this.#views.get(id) ?? null;
  }

  update(model: GamePresentationModel): void {
    const next = toScene(model);
    const { removed, created, updated, arranged } = compareScenes(this.#scene, next);
    this.#scene = next;

    const old = removed.flatMap((id) => this.getView(id) ?? []);
    for (const id of removed) this.#views.delete(id);
    for (const { node } of created) this.#views.set(node.id, new NodeView(node));
    for (const { node } of updated) this.getView(node.id)?.update(node);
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

  #getContainer(parent: ParentId): Container | null {
    if (parent === WORLD) return this.world;
    if (parent === SCREEN) return this.screen;
    return this.getView(parent)?.children ?? null;
  }
}
