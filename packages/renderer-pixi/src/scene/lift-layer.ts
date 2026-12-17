import type { Point } from '@boardgame-studio/presentation-contract';
import { Container, Matrix } from 'pixi.js';
import type { NodeView } from './node-view.js';

/** Where a node is drawn on the screen. */
export interface Pose extends Point {
  readonly scaleX: number;
  readonly scaleY: number;
  /** In radians. */
  readonly rotation: number;
  readonly opacity: number;
}

/**
 * Shows nodes above everything else while the player drags them, or while they are animated.
 *
 * Only the content of a node moves here. Its place in the tree stays, so a new model can still
 * change it.
 */
export class LiftLayer {
  readonly container = new Container({ label: 'lifted' });
  readonly #holders = new Map<NodeView, Container>();

  isLifted(view: NodeView): boolean {
    return this.#holders.has(view);
  }

  /** Takes a node out of its place. It stays where it is on the screen. */
  lift(view: NodeView): void {
    if (this.isLifted(view)) return;
    const holder = new Container();
    this.#holders.set(view, holder);
    this.container.addChild(holder);
    applyPose(holder, getPlace(view));
    holder.addChild(view.content);
  }

  move(view: NodeView, pose: Partial<Pose>): void {
    const holder = this.#holders.get(view);
    if (holder) applyPose(holder, { ...readPose(holder), ...pose });
  }

  /** Puts a node back into its place. */
  drop(view: NodeView): void {
    const holder = this.#holders.get(view);
    if (!holder) return;
    this.#holders.delete(view);
    if (!view.root.destroyed) view.root.addChild(view.content);
    holder.destroy();
  }

  /** Forgets nodes that are not in the tree any more. */
  removeDestroyed(): void {
    for (const view of this.#holders.keys()) if (view.root.destroyed) this.drop(view);
  }

  /** Returns where a node is drawn now. */
  getPose(view: NodeView): Pose {
    const holder = this.#holders.get(view);
    return holder ? readPose(holder) : getPlace(view);
  }
}

/** Returns where a node belongs, also while it is lifted. */
export function getPlace(view: NodeView): Pose {
  const { a, b, c, d, tx, ty } = getStageTransform(view.root);
  let opacity = 1;
  for (let item: Container | null = view.root; item; item = item.parent) opacity *= item.alpha;
  return {
    x: tx,
    y: ty,
    scaleX: Math.hypot(a, b),
    scaleY: Math.hypot(c, d),
    rotation: Math.atan2(b, a),
    opacity,
  };
}

/** PixiJS updates its own value only when it draws, which can be too late. */
export function getStageTransform(item: Container): Matrix {
  const transform = new Matrix();
  for (let current: Container | null = item; current; current = current.parent) {
    current.updateLocalTransform();
    transform.prepend(current.localTransform);
  }
  return transform;
}

function readPose({ x, y, scale, rotation, alpha }: Container): Pose {
  return { x, y, scaleX: scale.x, scaleY: scale.y, rotation, opacity: alpha };
}

function applyPose(holder: Container, { x, y, scaleX, scaleY, rotation, opacity }: Pose): void {
  holder.position.set(x, y);
  holder.scale.set(scaleX, scaleY);
  holder.rotation = rotation;
  holder.alpha = opacity;
}
