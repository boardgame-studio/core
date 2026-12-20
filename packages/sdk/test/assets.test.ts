import { describe, expect, it } from 'vitest';
import { findAssets } from '../src/index.js';

describe('findAssets', () => {
  it('puts the ID of a plugin before its assets', () => {
    const plugin = { id: 'playing-cards', assets: 'assets', levels: ['core' as const] };
    expect(findAssets(plugin, ['assets/cards/back.svg'])).toEqual({
      'playing-cards:cards/back': 'assets/cards/back.svg',
    });
  });

  it('puts nothing before the assets of a game, also when game.json names its ID', () => {
    const game = { id: 'hearts', assets: 'assets' };
    expect(findAssets(game, ['assets/table.png'])).toEqual({ table: 'assets/table.png' });
  });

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
