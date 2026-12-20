import { Sprite, Text, Texture } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import {
  CARD_SIZE,
  CardStack,
  createCardBack,
  createCardFace,
  FaceCard,
  getCardBounds,
  spreadCards,
} from '../../src/pixi/index.js';

const texts = (face: ReturnType<typeof createCardFace>) =>
  face.children.flatMap((child) => {
    const found: string[] = [];
    const visit = (node: typeof child) => {
      if (node instanceof Text) found.push(node.text);
      for (const inner of node.children) visit(inner);
    };
    visit(child);
    return found;
  });

describe('the Pixi level of playing cards', () => {
  it('draws a face with the rank and the suit, red for hearts', () => {
    const face = createCardFace('TH');
    expect(texts(face)).toEqual(['10\n♥', '10\n♥', '♥']);
    const pip = face.children.at(-1);
    expect(pip instanceof Text && pip.style.fill).toBe('#c0392b');
    expect(Math.round(face.width)).toBeGreaterThanOrEqual(CARD_SIZE.width);
  });

  it('draws the back with an image, or plain without one', () => {
    expect(createCardBack(Texture.WHITE).children.some((child) => child instanceof Sprite)).toBe(
      true,
    );
    expect(createCardBack(null).children.some((child) => child instanceof Sprite)).toBe(false);
  });

  it('spreads cards in a row, closer when the row is too wide', () => {
    expect(spreadCards(3, { x: 0, cardWidth: 100, gap: 10, maxWidth: 1000 })).toEqual([
      -110, 0, 110,
    ]);
    const tight = spreadCards(5, { x: 50, cardWidth: 100, gap: 10, maxWidth: 300 });
    expect(tight).toEqual([-50, 0, 50, 100, 150]);
    expect(spreadCards(1, { x: 7, cardWidth: 100, gap: 10, maxWidth: 50 })).toEqual([7]);
  });
});

describe('the cards that a renderer moves', () => {
  it('keeps the pose of a face card, and its bounds', () => {
    const card = new FaceCard('QS');
    card.setPose({ x: 100, y: 200, width: 50, alpha: 0.5 });
    expect(card.container.scale.x).toBe(0.5);
    expect(card.container.alpha).toBe(0.5);
    expect(getCardBounds(card.pose)).toEqual({ x: 75, y: 165, width: 50, height: 70 });
    card.destroy();
  });

  it('shows a stack only while it has cards', () => {
    const stack = new CardStack(null);
    stack.setCount(0);
    expect(stack.container.visible).toBe(false);
    stack.setCount(12);
    expect(stack.container.visible).toBe(true);
    expect(texts(stack.container)).toContain('12');
  });
});
