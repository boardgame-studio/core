import type { AssetId, ButtonNode, Size, TextNode } from '@boardgame-studio/presentation-contract';
import { CanvasTextMetrics, TextStyle, type Texture } from 'pixi.js';

/** What drawing needs from the rest of the renderer. */
export interface DrawContext {
  /** Returns `null` when the image is missing or broken. */
  getTexture(asset: AssetId): Texture | null;
  /** Returns the font of the renderer when no asset is given, or when it is broken. */
  getFontFamily(asset?: AssetId): string;
}

const BUTTON_FONT_SIZE = 17;
const BUTTON_PADDING = 20;
/** Large enough for a finger. */
const BUTTON_HEIGHT = 44;

export function getTextStyle(node: TextNode | ButtonNode, context: DrawContext): TextStyle {
  if (node.kind === 'button') {
    return new TextStyle({
      fontFamily: context.getFontFamily(),
      fontSize: BUTTON_FONT_SIZE,
      fontWeight: 'bold',
      fill: '#ffffff',
    });
  }
  return new TextStyle({
    fontFamily: context.getFontFamily(node.font),
    fontSize: node.size,
    lineHeight: node.size * 1.25,
    fontWeight: node.weight ?? 'normal',
    fill: node.color,
    align: node.align ?? 'center',
    ...(node.maxWidth === undefined
      ? {}
      : { wordWrap: true, wordWrapWidth: node.maxWidth, breakWords: true }),
  });
}

/** Returns the room that a text needs, or a button with its text. */
export function measureText(node: TextNode | ButtonNode, context: DrawContext): Size {
  const { width, height } = CanvasTextMetrics.measureText(node.text, getTextStyle(node, context));
  return node.kind === 'text'
    ? { width, height }
    : { width: width + 2 * BUTTON_PADDING, height: BUTTON_HEIGHT };
}
