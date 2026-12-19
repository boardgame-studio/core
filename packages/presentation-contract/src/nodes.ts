import type { Point } from './geometry.js';
import type { InteractionBinding } from './interaction.js';

/** A color in the form `#rrggbb`. */
export type Color = string;

/**
 * Names a file of the game by its path in the `assets` folder of the manifest, without the ending.
 * For example, `assets/cards/back.svg` is `cards/back`.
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
  /**
   * Describes the node to players who cannot see it, such as "Queen of spades".
   *
   * A node needs it when players can use it or drop something on it, unless it shows a text.
   */
  readonly label?: string;
  readonly interaction?: InteractionBinding;
}

/**
 * Moves, turns, scales, or hides several nodes together. A group with an `interaction` is used as
 * one thing: the box around its children reacts, also between them.
 */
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
  /** A line around the image, for example to show that it is marked. */
  readonly outline?: Stroke;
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
/**
 * Arranges nodes on the screen, so that a game does not have to calculate positions.
 *
 * In a row or a column, the position of a child moves it away from its place, for example to lift a
 * selected card. In an `absolute` container, it is the distance from the top left corner.
 */
export interface ContainerNode extends Omit<NodeBase, 'rotation' | 'scale'> {
  readonly kind: 'container';
  readonly layout: 'row' | 'column' | 'absolute';
  readonly children: readonly ScreenNode[];
  /** The space between children. The default is 0. */
  readonly gap?: number;
  /** The space between the edge and the children. The default is 0. */
  readonly padding?: number;
  /**
   * Without a size, the container is as large as its children need. With a size, it is still never
   * larger than the room that it has.
   */
  readonly width?: number;
  readonly height?: number;
  /** Where the children are when the container is larger than they need. The default is `start`. */
  readonly justify?: 'start' | 'center' | 'end' | 'space-between';
  /** Where children are across the direction of the layout. The default is `center`. */
  readonly align?: 'start' | 'center' | 'end';
  /** Children cover each other when there is not enough room, like the cards in a hand. */
  readonly overlap?: boolean;
  readonly background?: {
    readonly fill?: Color;
    readonly stroke?: Stroke;
    readonly radius?: number;
  };
}

/** A container with a fixed place on the screen. */
export interface ScreenPanel extends ContainerNode {
  /** The default is `top-left`. */
  readonly anchor?:
    | 'top-left'
    | 'top'
    | 'top-right'
    | 'left'
    | 'center'
    | 'right'
    | 'bottom-left'
    | 'bottom'
    | 'bottom-right';
  /** The smallest distance to the edges of the screen. The default is 0. */
  readonly margin?: number;
}

/**
 * A table of rows and columns, such as scores or resources. Each column is as wide as its widest
 * cell. A table with more rows than `maxRows` shows buttons that scroll it, and its header stays.
 */
export interface TableNode extends Omit<NodeBase, 'rotation' | 'scale'> {
  readonly kind: 'table';
  readonly columns: readonly TableColumn[];
  readonly rows: readonly TableRow[];
  /** The rows that are visible at once. Without it, all rows are. */
  readonly maxRows?: number;
  /** The height of the text. The default is 14. */
  readonly size?: number;
  /** The color of the text. The default is a dark gray. */
  readonly color?: Color;
  /** The background of the table. Without it, the table has none. */
  readonly background?: Color;
}

export interface TableColumn {
  /** The header of the column. It may be empty. */
  readonly title: string;
  /** The default is `left` for the first column and `right` for the others. */
  readonly align?: 'left' | 'center' | 'right';
  /** The smallest width of the column. */
  readonly minWidth?: number;
}

export interface TableRow {
  /** One cell for each column. A missing cell is empty. */
  readonly cells: readonly TableCell[];
  /** Marks the row, such as the current player or the winner. */
  readonly highlight?: boolean;
  /** Shows the row in bold, such as a total. */
  readonly bold?: boolean;
}

/** A text, or a small image with an optional text after it, such as the icon of a resource. */
export type TableCell =
  string | { readonly text?: string; readonly icon?: AssetId; readonly color?: Color };

/** A node on the screen. */
export type ScreenNode = Exclude<WorldNode, GroupNode> | ContainerNode | TableNode;

/**
 * Covers part of the screen until the player closes it: a drawer at an edge of the screen, or a
 * dialog in the middle that dims everything behind it.
 *
 * The game opens it by adding it to `screen.overlays`, usually after a click that the adapter keeps
 * in its interaction, and closes it by leaving it out. The renderer draws a title and a close
 * button, and reports a `dismiss` intent when the player closes it. Content that does not fit gets
 * buttons that scroll it.
 */
export interface OverlayNode {
  readonly id: string;
  readonly kind: 'overlay';
  readonly style: 'drawer' | 'dialog';
  /** The edge of a drawer. The default is `right`. */
  readonly side?: 'left' | 'right' | 'bottom';
  readonly title: string;
  /** The content, from top to bottom. */
  readonly children: readonly ScreenNode[];
  /** Without a size, the overlay is as large as its content needs, but never larger than the screen. */
  readonly width?: number;
  readonly height?: number;
  /** The space between children. The default is 12. */
  readonly gap?: number;
  /** Without a close button, the game must offer another way out. The default is `true`. */
  readonly dismissible?: boolean;
}
export type SceneNode = WorldNode | ScreenNode;
/** Any node of a model. */
export type ModelNode = SceneNode | OverlayNode;
