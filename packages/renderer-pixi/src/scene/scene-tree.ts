import type {
  GamePresentationModel,
  Point,
  Rectangle,
  SceneNode,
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
import { getStageTransform } from './lift-layer.js';
import { NodeView } from './node-view.js';
import { contains } from './outline.js';

/** Keeps the display objects equal to the newest model, and touches only what changed. */
export class SceneTree {
  /** The board. The camera moves it. */
  readonly world = new Container({ label: 'world' });
  /** Covers the board, and does not move. */
  readonly screen = new Container({ label: 'screen' });
  readonly #context: DrawContext;
  readonly #views = new Map<string, NodeView>();
  /** Nodes that are gone, but still needed for an animation. */
  readonly #kept = new Map<string, NodeView>();
  #scene: Scene = EMPTY_SCENE;
  #worldTextResolution = 1;

  constructor(context: DrawContext) {
    this.#context = context;
  }

  getNode(id: string): SceneNode | null {
    return this.#scene.get(id)?.node ?? null;
  }

  getView(id: string): NodeView | null {
    return this.#views.get(id) ?? null;
  }

  /** Returns the smallest rectangle of the stage with the whole node, or `null` when it is hidden. */
  getBounds(id: string): Rectangle | null {
    const view = this.getView(id);
    if (!view) return null;
    const corners = view.getCorners();
    if (corners.length === 0) return null;
    const transform = getStageTransform(view.root);
    const points = corners.map((corner) => transform.apply(corner));
    const x = Math.min(...points.map((point) => point.x));
    const y = Math.min(...points.map((point) => point.y));
    return {
      x,
      y,
      width: Math.max(...points.map((point) => point.x)) - x,
      height: Math.max(...points.map((point) => point.y)) - y,
    };
  }

  get nodeCount(): number {
    return this.#views.size;
  }

  /** Returns a node and everything inside it. */
  getFamily(id: string): string[] {
    const node = this.getNode(id);
    const children = node && 'children' in node ? node.children : [];
    return [id, ...children.flatMap((child) => this.getFamily(child.id))];
  }

  isInWorld(id: string): boolean {
    const parent = this.#scene.get(id)?.parent;
    return parent !== undefined && this.#isInWorld(parent);
  }

  /**
   * `places` contains the place of each visible node on the screen. Nodes in `kept` disappear from
   * the tree, but their display objects stay until `destroyKept`.
   */
  update(
    model: GamePresentationModel,
    places: ScreenLayout,
    kept: ReadonlySet<string> = new Set(),
  ): void {
    const next = toScene(model);
    const { removed, created, updated, arranged } = compareScenes(this.#scene, next);
    this.#scene = next;

    const old = removed.filter((id) => !kept.has(id)).flatMap((id) => this.getView(id) ?? []);
    for (const id of removed) {
      const view = this.getView(id);
      if (view && kept.has(id)) this.#kept.set(id, view);
    }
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

  destroyKept(ids: readonly string[]): void {
    for (const id of ids) {
      this.#kept.get(id)?.destroy();
      this.#kept.delete(id);
    }
  }

  /** Draws every node again with the next update. */
  invalidate(): void {
    for (const view of this.#views.values()) view.invalidate();
  }

  /**
   * Finds the front node at a point of the stage that `accepts` wants. A hit of a child counts for
   * its parents too.
   *
   * On the board, a node without a use does not block what is behind it, such as the cell below a
   * piece. On the screen it does, so that a click on a panel never reaches the board.
   */
  hit(point: Point, accepts: (node: SceneNode) => boolean, ignoredId?: string): SceneNode | null {
    for (const id of this.#findAt(point, ignoredId)) {
      const node = this.#findAccepted(id, accepts);
      if (node) return node;
      if (this.#covers(id)) return null;
    }
    return null;
  }

  /** Says whether the front node at a point belongs to the screen, and not to the board. */
  isOnScreen(point: Point): boolean {
    for (const id of this.#findAt(point)) if (this.#covers(id)) return true;
    return false;
  }

  /** Returns the nodes at a point, from the front to the back. */
  *#findAt(point: Point, ignoredId?: string): Generator<string, void> {
    yield* this.#findIn(this.screen, point, ignoredId);
    yield* this.#findIn(this.world, point, ignoredId);
  }

  *#findIn(container: Container, point: Point, ignoredId?: string): Generator<string, void> {
    for (const { label: id } of container.children.toReversed()) {
      const view = this.getView(id);
      if (!view?.root.visible || id === ignoredId) continue;
      yield* this.#findIn(view.children, point, ignoredId);
      const local = getStageTransform(view.root).applyInverse(point);
      if (view.outline ? contains(view.outline, local) : this.#isUsableGroup(id, view, local)) {
        yield id;
      }
    }
  }

  /** A group that players can use reacts in the whole box around its children. */
  #isUsableGroup(id: string, view: NodeView, local: Point): boolean {
    const node = this.getNode(id);
    if (node?.kind !== 'group' || !node.interaction) return false;
    const corners = view.getCorners();
    if (corners.length === 0) return false;
    const xs = corners.map(({ x }) => x);
    const ys = corners.map(({ y }) => y);
    return (
      local.x >= Math.min(...xs) &&
      local.x <= Math.max(...xs) &&
      local.y >= Math.min(...ys) &&
      local.y <= Math.max(...ys)
    );
  }

  #findAccepted(id: string, accepts: (node: SceneNode) => boolean): SceneNode | null {
    for (
      let entry = this.#scene.get(id);
      entry;
      entry = typeof entry.parent === 'string' ? this.#scene.get(entry.parent) : undefined
    ) {
      if (accepts(entry.node)) return entry.node;
    }
    return null;
  }

  #covers(id: string): boolean {
    const entry = this.#scene.get(id);
    if (!entry || this.#isInWorld(entry.parent)) return false;
    const { node } = entry;
    return node.kind === 'container' ? node.background !== undefined : node.kind !== 'text';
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
