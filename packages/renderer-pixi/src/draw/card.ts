import type { CardFace, CardNode } from '@boardgame-studio/presentation-contract';
import { Container, Graphics, Text } from 'pixi.js';
import { drawImage } from './image.js';
import type { DrawContext } from './style.js';

/** Without it, phones show suits such as ♥ as a small picture in their own colors. */
const AS_TEXT = '\uFE0E';

export function drawCard(node: CardNode, context: DrawContext): Container[] {
  const { width, height, face, back, outline } = node;
  const radius = Math.min(width, height) * 0.09;
  const side = face ? drawFace(face, node, context) : drawBack(back, node, context);
  const edge = new Graphics().roundRect(-width / 2, -height / 2, width, height, radius);
  // An outline is outside of the card, so that it does not cover the content.
  if (outline) edge.stroke({ color: outline.color, width: outline.width, alignment: 0 });
  else edge.stroke({ color: '#000000', alpha: 0.35, width: 1, alignment: 1 });
  return [...side, edge];
}

function drawBack(
  { asset, color = '#3a5a8c' }: NonNullable<CardNode['back']> = {},
  { width, height }: CardNode,
  context: DrawContext,
): Container[] {
  if (asset !== undefined) return [drawImage(asset, width, height, context)];
  const inset = Math.min(width, height) * 0.1;
  return [
    drawPaper(width, height, color),
    new Graphics()
      .roundRect(
        inset - width / 2,
        inset - height / 2,
        width - 2 * inset,
        height - 2 * inset,
        inset / 2,
      )
      .stroke({ color: '#ffffff', alpha: 0.5, width: Math.max(1, inset / 4) }),
  ];
}

function drawFace(
  { asset, text = '', symbol = '', color = '#1f2933', background = '#ffffff' }: CardFace,
  { width, height }: CardNode,
  context: DrawContext,
): Container[] {
  const side =
    asset === undefined
      ? drawPaper(width, height, background)
      : drawImage(asset, width, height, context);
  const write = (content: string, size: number, maxWidth: number) => {
    const label = new Text({
      text: content,
      anchor: 0.5,
      style: {
        fontFamily: context.getFontFamily(),
        fontSize: size,
        fontWeight: 'bold',
        fill: color,
      },
    });
    label.scale.set(Math.min(1, maxWidth / label.width));
    return label;
  };

  /** The corner stays visible when another card covers most of this one. */
  const createCorner = (turns: 0 | 1) => {
    const corner = new Container();
    const size = Math.min(width * 0.32, height * 0.2);
    const items = [text, symbol && symbol + AS_TEXT]
      .filter((content) => content !== '')
      .map((content) => write(content, size, width * 0.3));
    items.forEach((item, index) => {
      item.position.set(width * 0.2 - width / 2, height * 0.13 - height / 2 + index * size);
    });
    if (items.length > 0) corner.addChild(...items);
    corner.angle = turns * 180;
    return corner;
  };

  const center = symbol ? symbol + AS_TEXT : asset === undefined ? text : '';
  return [
    side,
    ...(text || symbol ? [createCorner(0), createCorner(1)] : []),
    ...(center ? [write(center, Math.min(width * 0.6, height * 0.42), width * 0.5)] : []),
  ];
}

function drawPaper(width: number, height: number, color: string): Graphics {
  const radius = Math.min(width, height) * 0.09;
  return new Graphics().roundRect(-width / 2, -height / 2, width, height, radius).fill(color);
}
