import type { SceneNode } from '@boardgame-studio/presentation-contract';
import { Container } from 'pixi.js';

/** The display objects of one node. They stay the same while the node changes. */
export class NodeView {
  /** Has the position of the node. */
  readonly root = new Container();
  /** Holds the display objects of the children. */
  readonly children = new Container();

  constructor(node: SceneNode) {
    this.root.label = node.id;
    this.root.addChild(this.children);
    this.update(node);
  }

  update(node: SceneNode): void {
    const { x = 0, y = 0, opacity = 1, visible = true } = node;
    const { rotation = 0, scale = 1 } = node.kind === 'container' ? {} : node;
    this.root.position.set(x, y);
    this.root.angle = rotation;
    this.root.scale.set(scale);
    this.root.alpha = opacity;
    this.root.visible = visible;
  }

  /** The children belong to their own views, so they are not destroyed. */
  destroy(): void {
    this.children.removeChildren();
    this.root.destroy({ children: true });
  }
}
