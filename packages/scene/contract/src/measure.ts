import type { ButtonNode, TextNode } from './nodes.js';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * Returns the room that a text needs, or a button with its text.
 *
 * Only the renderer knows its fonts, so it provides this function.
 */
export type MeasureText = (node: TextNode | ButtonNode) => Size;
