import type { Point } from './geometry.js';

/** A color in the form `#rrggbb`. */
export type Color = string;

/**
 * Names a file of the game, such as `card-back`. The game's manifest knows the path.
 *
 * Every player can read it, so it must not reveal a hidden card.
 */
export type AssetId = string;

export interface Stroke {
  readonly color: Color;
  readonly width: number;
}

interface NodeBase {
  /**
   * Identifies the node in the whole model. The same thing keeps the same ID in later models, so
   * that the renderer can update it and animate it.
   *
   * Every player can read it, so it must not reveal a hidden card, or let a player follow one.
   */
  readonly id: string;
  /** The position in the parent. The default is 0. */
  readonly x?: number;
  readonly y?: number;
  /** In degrees, clockwise around the position of the node. */
  readonly rotation?: number;
  /** The default is 1. */
  readonly scale?: number;
  /** From 0 to 1. The default is 1. */
  readonly opacity?: number;
  /** An invisible node is not drawn, and players cannot use it. The default is `true`. */
  readonly visible?: boolean;
  /**
   * Nodes in a higher layer cover their siblings in a lower one. In the same layer, later nodes
   * cover earlier ones. The default is 0.
   */
  readonly layer?: number;
  /** Describes the node to players who cannot see it, such as "Queen of spades". */
  readonly label?: string;
}

/** Moves, turns, scales, or hides several nodes together. */
export interface GroupNode extends NodeBase {
  readonly kind: 'group';
  readonly children: readonly WorldNode[];
}

/** An image. Its center is at the position of the node. */
export interface SpriteNode extends NodeBase {
  readonly kind: 'sprite';
  readonly asset: AssetId;
  readonly width: number;
  readonly height: number;
}

/** A drawn shape. The center of a rectangle or a circle is at the position of the node. */
export interface ShapeNode extends NodeBase {
  readonly kind: 'shape';
  readonly form:
    | {
        readonly type: 'rectangle';
        readonly width: number;
        readonly height: number;
        /** The radius of the corners. The default is 0. */
        readonly radius?: number;
      }
    | { readonly type: 'circle'; readonly radius: number }
    | {
        readonly type: 'polygon';
        /** At least three corners, as seen from the position of the node. */
        readonly points: readonly Point[];
      };
  readonly fill?: Color;
  readonly stroke?: Stroke;
}

/** Text. Its center is at the position of the node. */
export interface TextNode extends NodeBase {
  readonly kind: 'text';
  readonly text: string;
  /** The height of a line, without the space between lines. */
  readonly size: number;
  readonly color: Color;
  readonly weight?: 'normal' | 'bold';
  /** A font file of the game. Without it, the renderer uses its own font. */
  readonly font?: AssetId;
  /** Longer text continues on the next line. */
  readonly maxWidth?: number;
  /** For text with several lines. The default is `center`. */
  readonly align?: 'left' | 'center' | 'right';
}

/** A control with a text. The renderer decides how it looks. */
export interface ButtonNode extends NodeBase {
  readonly kind: 'button';
  readonly text: string;
  /** `primary` stands out. Use it for the expected next step. The default is `neutral`. */
  readonly tone?: 'primary' | 'neutral';
  /** Without a size, the button is as large as its text needs. */
  readonly width?: number;
  readonly height?: number;
}

/** A card or a tile with two sides. Its center is at the position of the node. */
export interface CardNode extends NodeBase {
  readonly kind: 'card';
  readonly width: number;
  readonly height: number;
  /** What the front shows, or `null` when the card lies face down. */
  readonly face: CardFace | null;
  readonly back?: { readonly asset?: AssetId; readonly color?: Color };
  readonly outline?: Stroke;
}

/** An image, or a simple front with a text in the corner and a symbol in the middle. */
export interface CardFace {
  readonly asset?: AssetId;
  readonly text?: string;
  readonly symbol?: string;
  /** The color of the text and the symbol. */
  readonly color?: Color;
  readonly background?: Color;
}

/** A node on the board. */
export type WorldNode = GroupNode | SpriteNode | ShapeNode | TextNode | ButtonNode | CardNode;
/** A node on the screen. */
export type ScreenNode = Exclude<WorldNode, GroupNode>;
export type SceneNode = WorldNode | ScreenNode;
