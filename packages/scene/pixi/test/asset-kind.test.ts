import { describe, expect, it } from 'vitest';
import { getAssetKind, isSvg } from '../src/assets/asset-kind.js';

describe('getAssetKind', () => {
  it.each([
    ['/assets/a.png', 'image'],
    ['https://example.com/a.svg?v=2', 'image'],
    ['data:image/svg+xml,%3csvg', 'image'],
    ['/a.woff2#x', 'font'],
    ['data:font/woff2;base64,AA', 'font'],
    ['/sound.mp3', null],
    ['/png', null],
  ])('recognizes %s as %s', (url, kind) => {
    expect(getAssetKind(url)).toBe(kind);
  });

  it('recognizes SVG files', () => {
    expect(['/a.svg', '/a.svg?x', 'data:image/svg+xml;base64,A', '/svg.png'].map(isSvg)).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});
