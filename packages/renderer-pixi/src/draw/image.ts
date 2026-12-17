import type { AssetId } from '@boardgame-studio/presentation-contract';
import { Graphics, Sprite, type Container } from 'pixi.js';
import type { DrawContext } from './style.js';

/** Draws an image of the game, or a sign that it is missing. */
export function drawImage(
  asset: AssetId,
  width: number,
  height: number,
  context: DrawContext,
): Container {
  const texture = context.getTexture(asset);
  if (texture) return new Sprite({ texture, anchor: 0.5, width, height });
  const [x, y] = [width / 2, height / 2];
  return new Graphics()
    .rect(-x, -y, width, height)
    .fill('#ffd6f5')
    .stroke({ color: '#b5179e', width: 2, alignment: 1 })
    .moveTo(-x, -y)
    .lineTo(x, y)
    .moveTo(x, -y)
    .lineTo(-x, y)
    .stroke({ color: '#b5179e', width: 2 });
}
