import { existsSync } from 'node:fs';
import path from 'node:path';
import { findAssets, parsePluginManifest } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import manifest from '../plugin.json' with { type: 'json' };
import { CARD_BACK, fanOfBacks, getCardFace, getCardName } from '../src/presentation/index.js';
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

  it('show a hidden hand as a fan of backs that reveals nothing', () => {
    const fan = fanOfBacks('player-1-hand', 3, { width: 56, height: 78 });
    expect(fan.map(({ id }) => id)).toEqual([
      'player-1-hand-0',
      'player-1-hand-1',
      'player-1-hand-2',
    ]);
    expect(fan.every(({ face, back }) => face === null && back === CARD_BACK)).toBe(true);
    const [left, middle, right] = fan;
    expect(middle).toMatchObject({ x: 0, y: 0, rotation: 0 });
    expect(left?.x).toBe(-(right?.x ?? 0));
    expect(left?.rotation).toBeLessThan(0);
    expect(fanOfBacks('empty', 0, { width: 56, height: 78 })).toEqual([]);
  });
});
