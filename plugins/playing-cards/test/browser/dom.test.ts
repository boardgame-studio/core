import { describe, expect, it } from 'vitest';
import { CARD_STYLES, createCard, createCardBack } from '../../src/dom/index.js';

describe('the DOM level of playing cards', () => {
  it('shows a face with the rank, the suit and the name', () => {
    const card = createCard('TH');
    expect(card.tagName).toBe('DIV');
    expect(card.getAttribute('role')).toBe('img');
    expect(card.getAttribute('aria-label')).toBe('10 of hearts');
    expect(card.dataset.card).toBe('TH');
    expect(card.classList.contains('is-red')).toBe(true);
    expect(card.textContent).toBe('10♥♥');
    expect(createCard('QS').classList.contains('is-red')).toBe(false);
  });

  it('makes a button of a card that the player can use', () => {
    const card = createCard('AS', { tag: 'button', attributes: { 'data-thing': 'AS' } });
    expect(card).toBeInstanceOf(HTMLButtonElement);
    expect(card.getAttribute('type')).toBe('button');
    expect(card.getAttribute('role')).toBeNull();
    expect(card.dataset.thing).toBe('AS');
  });

  it('shows the back with the image of the plugin, and tells when the image is missing', () => {
    const missing: string[] = [];
    const back = createCardBack({ 'playing-cards:card-back': 'data:image/svg+xml,' });
    expect(back.querySelector('img')).not.toBeNull();
    const plain = createCardBack({}, { alt: 'A card', onMissing: (id) => missing.push(id) });
    expect(plain.querySelector('img')).toBeNull();
    expect(plain.getAttribute('aria-label')).toBe('A card');
    expect(missing).toEqual(['playing-cards:card-back']);
  });

  it('sizes the cards by --card-width', () => {
    const style = document.createElement('style');
    style.textContent = CARD_STYLES;
    const card = createCard('2C', { attributes: { style: '--card-width: 50px' } });
    document.body.append(style, card);
    const { width, height } = card.getBoundingClientRect();
    expect([width, height]).toEqual([50, 70]);
    style.remove();
    card.remove();
  });
});
