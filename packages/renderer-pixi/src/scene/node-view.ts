import type { Point, Rectangle, SceneNode, Size } from '@boardgame-studio/presentation-contract';
import { Container, Graphics, Text } from 'pixi.js';
import { drawNode } from '../draw/draw-node.js';
import { measureText, type DrawContext } from '../draw/style.js';
import { isSame } from './compare.js';
import { getOutline, type Outline } from './outline.js';

/**
 * Feedback for the player: the pointer is on the node, the dragged node can be dropped here, or it
 * would be dropped here now.
 */
export type Feedback = 'hover' | 'target' | 'drop';

/** The display objects of one node. They stay the same while the node changes. */
export class NodeView {
  /** Has the position of the node. */
  readonly root = new Container();
  /** Holds everything that is drawn. */
  readonly content = new Container();
  /** Holds the drawing of the node itself. */
  readonly body = new Container();
  /** Holds the display objects of the children. */
  readonly children = new Container();
  readonly #feedback = new Graphics();
  readonly #highlight = new Graphics({ visible: false });
  readonly #context: DrawContext;
  #kind: Feedback | null = null;
  #highlightColor: string | null = null;
  #cardWidth: number | null = null;
  /** The edge of the node, or `null` for a group. */
  #outline: Outline | null = null;
  #textResolution = 1;
  #drawn: { readonly look: object; readonly size: Size | null } | null = null;

  constructor(id: string, context: DrawContext) {
    this.#context = context;
    this.root.label = id;
    this.content.addChild(this.body, this.children, this.#highlight, this.#feedback);
    this.root.addChild(this.content);
  }

  /** `place` is the place inside the parent, for a node on the screen. */
  update(node: SceneNode, place: Rectangle | null): void {
    const { opacity = 1, visible = true } = node;
    const { rotation = 0, scale = 1 } =
      node.kind === 'container' || node.kind === 'table' ? {} : node;
    this.root.alpha = opacity;
    this.root.visible = visible;
    this.root.angle = rotation;
    this.root.scale.set(scale);
    if (!place) {
      this.root.position.set(node.x ?? 0, node.y ?? 0);
    } else if (node.kind === 'container') {
      this.root.position.set(place.x, place.y);
    } else {
      this.root.position.set(place.x + place.width / 2, place.y + place.height / 2);
    }

    const look = getLook(node);
    // The place contains the scale, but the drawing does not.
    const size = place && { width: place.width / scale, height: place.height / scale };
    if (this.#drawn && isSame(this.#drawn, { look, size })) return;
    this.#drawn = { look, size };
    this.#outline = getOutline(node, size ?? getOwnSize(node, this.#context));
    this.#cardWidth = node.kind === 'card' ? node.width : null;
    this.#drawFeedback();
    this.#highlightColor = null;
    this.#clear();
    const drawing = drawNode(node, size, this.#context);
    if (drawing.length > 0) this.body.addChild(...drawing);
    this.#sharpen(this.body);
  }

  get outline(): Outline | null {
    return this.#outline;
  }

  /** The width of a card without its scale, or `null` for another node. */
  get cardWidth(): number | null {
    return this.#cardWidth;
  }

  /** Points around the node, as seen from its own position. */
  getCorners(): Point[] {
    const outline = this.#outline;
    if (outline?.type === 'polygon') return [...outline.points];
    const box = !outline
      ? this.children.getLocalBounds()
      : outline.type === 'circle'
        ? {
            x: -outline.radius,
            y: -outline.radius,
            width: 2 * outline.radius,
            height: 2 * outline.radius,
          }
        : { x: outline.x, y: outline.y, ...outline.size };
    if (box.width <= 0 || box.height <= 0) return [];
    return [0, 1].flatMap((right) =>
      [0, 1].map((down) => ({ x: box.x + right * box.width, y: box.y + down * box.height })),
    );
  }

  /** Draws attention to the node. `strength` is between 0 and 1. */
  setHighlight(color: string | null, strength: number): void {
    this.#highlight.visible = color !== null;
    this.#highlight.alpha = strength;
    if (color === null || color === this.#highlightColor) return;
    this.#highlightColor = color;
    this.#drawEdge(this.#highlight.clear())
      .fill({ color, alpha: 0.25 })
      .stroke({ color, width: 6, alignment: 0.5 });
  }

  /** Puts the current drawing aside, so that it stays visible while the node gets a new one. */
  keepDrawing(): Container {
    const old = new Container();
    // `removeChildren` returns them in the wrong order.
    const drawing = [...this.body.children];
    if (drawing.length > 0) old.addChild(...drawing);
    this.content.addChildAt(old, 0);
    this.#drawn = null;
    return old;
  }

  setFeedback(kind: Feedback | null): void {
    if (kind === this.#kind) return;
    this.#kind = kind;
    this.#drawFeedback();
  }

  setTextResolution(resolution: number): void {
    if (resolution === this.#textResolution) return;
    this.#textResolution = resolution;
    this.#sharpen(this.body);
  }

  /** Draws the node again at the next update, for example with a font that has arrived. */
  invalidate(): void {
    this.#drawn = null;
  }

  /** The children belong to their own views, so they are not destroyed. */
  destroy(): void {
    this.children.removeChildren();
    this.content.destroy({ children: true });
    this.root.destroy();
  }

  #drawFeedback(): void {
    const graphics = this.#feedback.clear();
    if (this.#kind === null) return;
    const { color, width, fill } = FEEDBACK_STYLES[this.#kind];
    this.#drawEdge(graphics).fill({ color, alpha: fill }).stroke({ color, width, alignment: 0.5 });
  }

  #drawEdge(graphics: Graphics): Graphics {
    if (!this.#outline) {
      const { x, y, width, height } = this.children.getLocalBounds();
      return graphics.rect(x, y, width, height);
    }
    switch (this.#outline.type) {
      case 'box': {
        const { x, y, size, radius } = this.#outline;
        return graphics.roundRect(x, y, size.width, size.height, radius);
      }
      case 'circle':
        return graphics.circle(0, 0, this.#outline.radius);
      case 'polygon':
        return graphics.poly([...this.#outline.points]);
    }
  }

  #sharpen(parent: Container): void {
    for (const child of parent.children) {
      if (child instanceof Text) child.resolution = this.#textResolution;
      else this.#sharpen(child);
    }
  }

  #clear(): void {
    for (const child of this.body.removeChildren()) child.destroy({ children: true });
  }
}

const FEEDBACK_STYLES: Record<
  Feedback,
  { readonly color: string; readonly width: number; readonly fill: number }
> = {
  hover: { color: '#ffffff', width: 2, fill: 0.12 },
  target: { color: '#7ee0a1', width: 3, fill: 0.1 },
  drop: { color: '#7ee0a1', width: 5, fill: 0.35 },
};

/** Leaves out everything that does not change the drawing. */
function getLook(node: SceneNode): object {
  return {
    ...node,
    ...{ x: 0, y: 0, rotation: 0, scale: 0, opacity: 0, visible: 0, layer: 0, label: 0 },
    children: 0,
    interaction: node.interaction?.disabled === true,
  };
}

/** The size of a button or a text on the board, where nothing calculates a place for it. */
function getOwnSize(node: SceneNode, context: DrawContext): Size | null {
  if (node.kind === 'text') return measureText(node, context);
  if (node.kind !== 'button') return null;
  const { width, height } = measureText(node, context);
  return { width: node.width ?? width, height: node.height ?? height };
}
