import { Container, Graphics, Sprite, Text, type Texture } from 'pixi.js';
import { getCardMarks, type PlayingCard } from '../core/index.js';

export { CARD_BACK_ASSET, getCardName } from '../core/index.js';

/** The size at which the faces and backs are drawn. Scale the container for another size. */
export const CARD_SIZE = { width: 100, height: 140 } as const;

const RED = '#c0392b';
const BLACK = '#1f2933';
const RADIUS = 10;

/**
 * The face of a card: the rank and the suit in two corners, and the suit large in the middle. Its
 * origin is the middle of the card, so that it turns and scales around it.
 */
export function createCardFace(card: PlayingCard): Container {
  const { rank, symbol, isRed } = getCardMarks(card);
  const { width, height } = CARD_SIZE;
  const color = isRed ? RED : BLACK;
  const face = new Container();
  face.addChild(
    new Graphics()
      .roundRect(-width / 2, -height / 2, width, height, RADIUS)
      .fill('#fdfaf5')
      .stroke({ width: 1.5, color: '#c9c2b5' }),
  );
  const corner = (rotation: number) => {
    const text = new Text({
      text: `${rank}\n${symbol}`,
      style: { fill: color, fontSize: 22, fontWeight: '700', align: 'center', lineHeight: 22 },
    });
    text.anchor.set(0.5, 0);
    const box = new Container();
    box.addChild(text);
    box.position.set(-width / 2 + 16, -height / 2 + 6);
    const turn = new Container();
    turn.addChild(box);
    turn.rotation = rotation;
    return turn;
  };
  const pip = new Text({ text: symbol, style: { fill: color, fontSize: 52 } });
  pip.anchor.set(0.5);
  face.addChild(corner(0), corner(Math.PI), pip);
  return face;
}

/**
 * The back of a card, with the image of this plugin, as the asset `CARD_BACK_ASSET`. Without a
 * texture it is a plain colored back.
 */
export function createCardBack(texture: Texture | null): Container {
  const { width, height } = CARD_SIZE;
  const back = new Container();
  const shape = new Graphics()
    .roundRect(-width / 2, -height / 2, width, height, RADIUS)
    .fill('#7b2d3b');
  back.addChild(shape);
  if (texture) {
    const image = new Sprite(texture);
    image.width = width;
    image.height = height;
    image.position.set(-width / 2, -height / 2);
    const mask = new Graphics()
      .roundRect(-width / 2, -height / 2, width, height, RADIUS)
      .fill(0xffffff);
    image.mask = mask;
    back.addChild(image, mask);
  }
  back.addChild(
    new Graphics()
      .roundRect(-width / 2, -height / 2, width, height, RADIUS)
      .stroke({ width: 1.5, color: '#00000055' }),
  );
  return back;
}

/**
 * The middles of cards spread in a row, such as a hand: as far apart as `gap` allows, and closer
 * when the row would be wider than `maxWidth`. The row is centered on `x`.
 */
export function spreadCards(
  count: number,
  { x, cardWidth, gap, maxWidth }: { x: number; cardWidth: number; gap: number; maxWidth: number },
): number[] {
  const step = Math.min(cardWidth + gap, (maxWidth - cardWidth) / Math.max(count - 1, 1));
  return Array.from({ length: count }, (_, index) => x + (index - (count - 1) / 2) * step);
}
