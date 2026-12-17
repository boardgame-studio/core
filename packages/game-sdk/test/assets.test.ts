import { describe, expect, it } from 'vitest';
import { findAssets } from '../src/index.js';

describe('findAssets', () => {
  const files = [
    'game.json',
    'assets/board.png',
    'assets/cards/back.v2.svg',
    'assets/.DS_Store',
    'assets/cards/.hidden/a.png',
    'assets-old/board.png',
  ];

  it('names files by their path in the folder', () => {
    const expected = { board: 'assets/board.png', 'cards/back.v2': 'assets/cards/back.v2.svg' };
    expect(findAssets({ assets: 'assets' }, files)).toEqual(expected);
    expect(findAssets({ assets: 'assets/' }, files)).toEqual(expected);
  });

  it('finds nothing without a folder in the manifest', () => {
    expect(findAssets({}, files)).toEqual({});
  });

  it('refuses two files with the same ID', () => {
    expect(() => findAssets({ assets: 'a' }, ['a/x.png', 'a/x.svg'])).toThrow(
      expect.objectContaining({ code: 'DUPLICATE_ASSET' }),
    );
  });
});
