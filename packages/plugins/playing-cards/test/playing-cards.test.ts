import { existsSync } from 'node:fs';
import path from 'node:path';
import { findAssets, parsePluginManifest } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import manifest from '../plugin.json' with { type: 'json' };
import { CARD_BACK, getCardFace, getCardName } from '../src/presentation/index.js';
import { createPlayingCards, rankOf, suitOf } from '../src/rules/index.js';

describe('playing cards', () => {
  it('are 52 different cards with a suit and a rank', () => {
    const cards = createPlayingCards();
    expect(new Set(cards).size).toBe(52);
    expect(cards).toContain('TH');
    expect([rankOf('QS'), suitOf('QS')]).toEqual(['Q', 'S']);
  });

  it('have different names, and faces that show them', () => {
    const names = createPlayingCards().map(getCardName);
    expect(new Set(names).size).toBe(52);
    expect(names).toEqual(expect.arrayContaining(['Queen of spades', '10 of hearts']));
    expect(getCardFace('TH')).toMatchObject({ text: '10', symbol: '♥', color: '#c0392b' });
  });

  it('have an image for the back', () => {
    const result = parsePluginManifest(manifest);
    if (!result.ok) throw new Error(result.message);
    const file = 'assets/card-back.svg';
    expect(findAssets(result.manifest, [file])).toEqual({ [CARD_BACK.asset]: file });
    expect(existsSync(path.join(import.meta.dirname, '..', file))).toBe(true);
  });
});
