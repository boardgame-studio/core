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

/** Where a card is: its middle, its width, and how much it shows. */
export interface CardPose {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly alpha: number;
}

/** The rectangle that a card in this pose covers. */
export function getCardBounds({ x, y, width }: CardPose): {
  x: number;
  y: number;
  width: number;
  height: number;
} {
  const height = (width * CARD_SIZE.height) / CARD_SIZE.width;
  return { x: x - width / 2, y: y - height / 2, width, height };
}

/**
 * A card that shows its face and keeps its pose, so that a renderer can move it from where it is
 * to a new place. An outline marks it, such as a card that can be played.
 */
export class FaceCard {
  readonly card: PlayingCard;
  readonly container = new Container();
  readonly #outline = new Graphics();
  #pose: CardPose = { x: 0, y: 0, width: CARD_SIZE.width, alpha: 1 };

  constructor(card: PlayingCard) {
    this.card = card;
    this.container.addChild(createCardFace(card), this.#outline);
  }

  get pose(): CardPose {
    return this.#pose;
  }

  setPose(pose: CardPose): void {
    this.#pose = pose;
    this.container.position.set(pose.x, pose.y);
    this.container.scale.set(pose.width / CARD_SIZE.width);
    this.container.alpha = pose.alpha;
  }

  setOutline(color: string | null): void {
    this.#outline.clear();
    if (!color) return;
    const { width, height } = CARD_SIZE;
    this.#outline
      .roundRect(-width / 2 - 3, -height / 2 - 3, width + 6, height + 6, RADIUS + 2)
      .stroke({ width: 5, color });
  }

  destroy(): void {
    this.container.destroy({ children: true });
  }
}

/**
 * A back of a card with a number on it, for cards that a player does not see, such as the hand of
 * another player or a pile of taken cards. It is hidden when the number is 0.
 */
export class CardStack {
  readonly container = new Container();
  readonly #count = new Text({
    text: '',
    style: { fill: '#ffffff', fontSize: 30, fontWeight: '700' },
  });

  constructor(texture: Texture | null) {
    this.#count.anchor.set(0.5);
    this.container.addChild(
      createCardBack(texture),
      new Graphics().circle(0, 0, 26).fill({ color: '#000000', alpha: 0.7 }),
      this.#count,
    );
  }

  setCount(count: number): void {
    this.container.visible = count > 0;
    this.#count.text = String(count);
  }
}
