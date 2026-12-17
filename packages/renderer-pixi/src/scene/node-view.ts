import type { Rectangle, SceneNode, Size } from '@boardgame-studio/presentation-contract';
import { Container, Text } from 'pixi.js';
import { drawNode } from '../draw/draw-node.js';
import type { DrawContext } from '../draw/style.js';
import { isSame } from './compare.js';

/** The display objects of one node. They stay the same while the node changes. */
export class NodeView {
  /** Has the position of the node. */
  readonly root = new Container();
  /** Holds the drawing of the node itself. */
  readonly body = new Container();
  /** Holds the display objects of the children. */
  readonly children = new Container();
  readonly #context: DrawContext;
  #textResolution = 1;
  #drawn: { readonly look: object; readonly size: Size | null } | null = null;

  constructor(id: string, context: DrawContext) {
    this.#context = context;
    this.root.label = id;
    this.root.addChild(this.body, this.children);
  }

  /** `place` is the place inside the parent, for a node on the screen. */
  update(node: SceneNode, place: Rectangle | null): void {
    const { opacity = 1, visible = true } = node;
    const { rotation = 0, scale = 1 } = node.kind === 'container' ? {} : node;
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
    this.#clear();
    const drawing = drawNode(node, size, this.#context);
    if (drawing.length > 0) this.body.addChild(...drawing);
    this.#sharpen(this.body);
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
    this.root.destroy({ children: true });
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

/** Leaves out everything that does not change the drawing. */
function getLook(node: SceneNode): object {
  return {
    ...node,
    ...{ x: 0, y: 0, rotation: 0, scale: 0, opacity: 0, visible: 0, layer: 0, label: 0 },
    children: 0,
    interaction: node.interaction?.disabled === true,
  };
}
