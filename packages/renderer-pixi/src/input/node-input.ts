import type {
  InteractionBinding,
  InteractionIntent,
  Point,
  SceneNode,
} from '@boardgame-studio/presentation-contract';
import type { LiftLayer } from '../scene/lift-layer.js';
import type { SceneTree } from '../scene/scene-tree.js';

interface Drag {
  readonly id: string;
  /** The distance from the pointer to the position of the node. */
  readonly offset: Point;
  target: string | null;
}

export interface NodeInputOptions {
  readonly tree: SceneTree;
  readonly lifted: LiftLayer;
  readonly emit: (intent: InteractionIntent) => void;
  /** The player takes a node, so it must not move by itself any more. */
  readonly onDragStart: () => void;
  readonly setCursor: (cursor: string) => void;
}

/** Decides which node the pointer means, shows feedback on it, and creates intents. */
export class NodeInput {
  readonly #options: NodeInputOptions;
  #hovered: string | null = null;
  #pressed: { readonly id: string; readonly point: Point } | null = null;
  #drag: Drag | null = null;
  /** A node that was dropped, and waits for the next model. */
  #dropped: string | null = null;
  /** Where the node goes that the player carries with the keyboard. */
  #keyboardTargets: readonly string[] = [];

  constructor(options: NodeInputOptions) {
    this.#options = options;
  }

  hover(point: Point | null): void {
    const node = point && this.#findUsable(point);
    this.#setHovered(node?.id ?? null);
    const isOnlyDraggable = node?.interaction?.drag && !node.interaction.activate;
    this.#options.setCursor(node ? (isOnlyDraggable ? 'grab' : 'pointer') : '');
  }

  /** Returns what a movement of the pointer does from here. */
  press(point: Point, tolerance: number): 'drag' | 'pan' | 'nothing' {
    const { tree } = this.#options;
    const node = this.#findUsable(point, tolerance);
    this.#pressed = node && { id: node.id, point };
    this.#setHovered(node?.id ?? null);
    if (node?.interaction?.drag) return 'drag';
    return tree.isOnScreen(point) ? 'nothing' : 'pan';
  }

  click(point: Point, tolerance: number): void {
    const node = this.#findUsable(point, tolerance);
    const pressed = this.#pressed;
    this.#pressed = null;
    if (node && pressed?.id === node.id) this.#options.emit(getClickIntent(node));
  }

  drag(point: Point): void {
    const { tree, lifted, setCursor, onDragStart } = this.#options;
    if (!this.#drag) {
      const pressed = this.#pressed;
      const view = pressed && tree.getView(pressed.id);
      if (!view) return;
      onDragStart();
      const { id, point: start } = pressed;
      const { x, y } = lifted.getPose(view);
      this.#drag = { id, offset: { x: x - start.x, y: y - start.y }, target: null };
      this.#setHovered(null);
      this.#liftDragged();
      setCursor('grabbing');
    }
    const drag = this.#drag;
    const view = tree.getView(drag.id);
    if (view) lifted.move(view, { x: point.x + drag.offset.x, y: point.y + drag.offset.y });
    const target = this.#findDropTarget(point);
    if (target === drag.target) return;
    drag.target = target;
    this.#showTargets();
  }

  drop(point: Point): void {
    const drag = this.#drag;
    const targetId = this.#findDropTarget(point);
    if (!drag || targetId === null) {
      this.cancel();
      return;
    }
    this.#endDrag();
    this.#dropped = drag.id;
    this.#options.emit({ type: 'drag-end', nodeId: drag.id, targetId });
  }

  cancel(): void {
    const id = this.#drag?.id;
    this.#endDrag();
    if (id !== undefined) this.#putBack(id);
  }

  /** Shows where a node can go that the player carries with the keyboard. */
  showKeyboardTargets(ids: readonly string[]): void {
    const { tree } = this.#options;
    for (const id of this.#keyboardTargets) tree.getView(id)?.setFeedback(null);
    this.#keyboardTargets = ids;
    for (const id of ids) tree.getView(id)?.setFeedback('target');
  }

  /** Call it before the tree gets a new model. */
  beforeUpdate(): void {
    if (this.#dropped !== null) this.#putBack(this.#dropped);
    this.#dropped = null;
  }

  /** Call it when the tree has a new model. A drag continues when it is still possible. */
  afterUpdate(): void {
    const { tree, lifted } = this.#options;
    lifted.removeDestroyed();
    if (this.#drag) {
      if (this.#getBinding(this.#drag.id)?.drag) this.#showTargets();
      else this.cancel();
    }
    if (this.#hovered !== null && !this.#getBinding(this.#hovered)) this.#setHovered(null);
    if (this.#pressed && !tree.getView(this.#pressed.id)) this.#pressed = null;
  }

  /** Finds the node that the player means, unless it is disabled. */
  #findUsable(point: Point, tolerance = 0): SceneNode | null {
    const find = (at: Point) =>
      this.#options.tree.hit(at, ({ interaction }) => interaction !== undefined);
    const node = find(point);
    if (node) return this.#getBinding(node.id) ? node : null;
    if (tolerance === 0 || this.#options.tree.isOnScreen(point)) return null;
    // Nothing is here, so the player probably means something close to it.
    for (let turn = 0; turn < 8; turn++) {
      const angle = (turn * Math.PI) / 4;
      const near = find({
        x: point.x + Math.cos(angle) * tolerance,
        y: point.y + Math.sin(angle) * tolerance,
      });
      if (near && this.#getBinding(near.id)) return near;
    }
    return null;
  }

  #getBinding(id: string): InteractionBinding | null {
    const binding = this.#options.tree.getNode(id)?.interaction;
    return binding && !binding.disabled ? binding : null;
  }

  #getTargets(): readonly string[] {
    return (this.#drag && this.#getBinding(this.#drag.id)?.drag?.targets) ?? [];
  }

  #findDropTarget(point: Point): string | null {
    const targets = this.#getTargets();
    const dragged = this.#drag?.id;
    const node = this.#options.tree.hit(point, ({ id }) => targets.includes(id), dragged);
    return node?.id ?? null;
  }

  #liftDragged(): void {
    const view = this.#drag && this.#options.tree.getView(this.#drag.id);
    if (!view) return;
    this.#options.lifted.lift(view);
    this.#showTargets();
  }

  #putBack(id: string): void {
    const view = this.#options.tree.getView(id);
    if (view) this.#options.lifted.drop(view);
  }

  #endDrag(): void {
    for (const id of this.#getTargets()) this.#options.tree.getView(id)?.setFeedback(null);
    this.#drag = null;
    this.#pressed = null;
    this.#options.setCursor('');
  }

  #showTargets(): void {
    for (const id of this.#getTargets()) {
      const isBelow = id === this.#drag?.target;
      this.#options.tree.getView(id)?.setFeedback(isBelow ? 'drop' : 'target');
    }
  }

  #setHovered(id: string | null): void {
    if (this.#hovered === id) return;
    const { tree } = this.#options;
    if (this.#hovered !== null) tree.getView(this.#hovered)?.setFeedback(null);
    this.#hovered = id;
    if (id !== null) tree.getView(id)?.setFeedback('hover');
  }
}

function getClickIntent({ id, interaction }: SceneNode): InteractionIntent {
  return { type: interaction?.select ? 'select' : 'activate', nodeId: id };
}
