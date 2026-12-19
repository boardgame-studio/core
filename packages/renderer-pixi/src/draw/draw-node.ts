import type {
  ButtonNode,
  SceneNode,
  ShapeNode,
  Size,
  Stroke,
} from '@boardgame-studio/presentation-contract';
import { Graphics, Text, type Container } from 'pixi.js';
import { drawCard } from './card.js';
import { drawImage } from './image.js';
import { getTextStyle, type DrawContext } from './style.js';

/**
 * Draws a node without its children. The center is at 0, 0, but a container starts there with its
 * top left corner.
 *
 * `size` is the calculated size of a node on the screen. Nodes in the world do not have one.
 */
export function drawNode(node: SceneNode, size: Size | null, context: DrawContext): Container[] {
  switch (node.kind) {
    // `expandModel` turns tables into containers before they arrive here.
    case 'group':
    case 'table':
      return [];
    case 'sprite':
      return [
        drawImage(node.asset, node.width, node.height, context),
        ...(node.outline ? [drawOutline(node.width, node.height, node.outline)] : []),
      ];
    case 'shape':
      return [drawShape(node)];
    case 'text':
      return [new Text({ text: node.text, anchor: 0.5, style: getTextStyle(node, context) })];
    case 'button':
      return drawButton(node, size, context);
    case 'card':
      return drawCard(node, context);
    case 'container': {
      const { background } = node;
      if (!background || !size) return [];
      const { fill, stroke, radius = 0 } = background;
      const box = new Graphics().roundRect(0, 0, size.width, size.height, radius);
      if (fill !== undefined) box.fill(fill);
      if (stroke) box.stroke({ ...stroke, alignment: 1 });
      return [box];
    }
  }
}

function drawShape({ form, fill, stroke }: ShapeNode): Graphics {
  const graphics = new Graphics();
  switch (form.type) {
    case 'rectangle': {
      const { width, height, radius = 0 } = form;
      graphics.roundRect(-width / 2, -height / 2, width, height, radius);
      break;
    }
    case 'circle':
      graphics.circle(0, 0, form.radius);
      break;
    case 'polygon':
      graphics.poly([...form.points]);
      break;
  }
  if (fill !== undefined) graphics.fill(fill);
  if (stroke) graphics.stroke({ ...stroke });
  return graphics;
}

function drawButton(node: ButtonNode, size: Size | null, context: DrawContext): Container[] {
  const text = new Text({ text: node.text, anchor: 0.5, style: getTextStyle(node, context) });
  const width = size?.width ?? node.width ?? 0;
  const height = size?.height ?? node.height ?? 0;
  const box = new Graphics()
    .roundRect(-width / 2, -height / 2, width, height, 8)
    .fill(node.tone === 'primary' ? '#2563c9' : '#4b5766')
    .stroke({ color: '#ffffff', alpha: 0.25, width: 1, alignment: 1 });
  text.scale.set(Math.min(1, (width - 8) / text.width));
  if (node.interaction?.disabled) box.alpha = text.alpha = 0.45;
  return [box, text];
}

/** A line just outside of an image, so that it does not cover the image. */
function drawOutline(width: number, height: number, { color, width: line }: Stroke): Graphics {
  return new Graphics()
    .rect(-width / 2, -height / 2, width, height)
    .stroke({ color, width: line, alignment: 0 });
}
