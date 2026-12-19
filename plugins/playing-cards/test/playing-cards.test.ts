import { existsSync } from 'node:fs';
import path from 'node:path';
import { findAssets, parsePluginManifest } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import manifest from '../plugin.json' with { type: 'json' };
import {
  CARD_BACK_ASSET,
  createPlayingCards,
  getCardMarks,
  getCardName,
  rankOf,
  suitOf,
} from '../src/core/index.js';

describe('playing cards', () => {
  it('are 52 different cards with a suit and a rank', () => {
    const cards = createPlayingCards();
    expect(new Set(cards).size).toBe(52);
    expect(cards).toContain('TH');
    expect([rankOf('QS'), suitOf('QS')]).toEqual(['Q', 'S']);
  });

  it('have different names, and marks that show them', () => {
    const names = createPlayingCards().map(getCardName);
    expect(new Set(names).size).toBe(52);
    expect(names).toEqual(expect.arrayContaining(['Queen of spades', '10 of hearts']));
    expect(getCardMarks('TH')).toEqual({ rank: '10', symbol: '♥', isRed: true });
    expect(getCardMarks('KC')).toEqual({ rank: 'K', symbol: '♣', isRed: false });
  });

  it('have an image for the back', () => {
    const result = parsePluginManifest(manifest);
    if (!result.ok) throw new Error(result.message);
    const file = 'assets/card-back.svg';
    expect(findAssets(result.manifest, [file])).toEqual({ [CARD_BACK_ASSET]: file });
    expect(existsSync(path.join(import.meta.dirname, '..', file))).toBe(true);
  });
});
