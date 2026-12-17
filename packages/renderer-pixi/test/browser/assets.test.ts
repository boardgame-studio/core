import monoFont from '@fontsource/dejavu-mono/files/dejavu-mono-latin-400-normal.woff2?url';
import type { GamePresentationModel, WorldNode } from '@boardgame-studio/presentation-contract';
import { describe, expect, it, vi } from 'vitest';
import { page } from 'vitest/browser';
import { PixiRenderer } from '../../src/index.js';
import { assets, mountRenderer } from './stage.js';

const size = { width: 300, height: 200 };
const show = (children: readonly WorldNode[]): GamePresentationModel => ({
  version: 1,
  revision: 0,
  world: { background: '#20303c', children },
  screen: { panels: [] },
});
const sprite = (id: string, asset: string, x: number): WorldNode => ({
  kind: 'sprite',
  id,
  asset,
  x,
  y: 60,
  width: 60,
  height: 60,
});
const text = (id: string, y: number, font?: string): WorldNode => ({
  kind: 'text',
  id,
  text: 'Will it fit',
  x: 150,
  y,
  size: 24,
  color: '#f5f7fa',
  ...(font === undefined ? {} : { font }),
});

describe('assets', () => {
  it('show images and fonts, and a sign for what is missing', async () => {
    const onProgress = vi.fn();
    const onError = vi.fn();
    const broken = `data:image/png;base64,${btoa('not an image')}`;
    const { renderer } = await mountRenderer(size, {
      assets: { ...assets, broken, mono: monoFont, sound: '/sound.mp3' },
      onProgress,
      onError,
    });
    expect(onProgress.mock.calls).toEqual([0, 1, 2, 3, 4].map((loaded) => [loaded, 4]));
    expect(onError.mock.calls.map(([error]) => (error as Error).message)).toEqual([
      'The asset "broken" cannot be loaded.',
    ]);

    const model = show([
      sprite('a', 'token', 60),
      sprite('b', 'broken', 150),
      sprite('c', 'unknown', 240),
      text('d', 120, 'mono'),
      text('e', 160, 'no-font'),
    ]);
    await renderer.render(model);
    await renderer.render({ ...model, revision: 1 });
    expect(onError.mock.calls.slice(1).map(([error]) => (error as Error).message)).toEqual([
      'The game has no image with the asset ID "unknown".',
      'The game has no font with the asset ID "no-font".',
    ]);
    await expect.element(page.getByTestId('stage')).toMatchScreenshot('assets');
  });

  it('are released with the renderer', async () => {
    const { renderer } = await mountRenderer(size, { assets: { mono: monoFont } });
    const countFonts = () =>
      [...document.fonts].filter(({ family }) => family.includes('game-')).length;
    expect(countFonts()).toBe(1);
    await renderer.destroy();
    expect(countFonts()).toBe(0);
  });

  it('do not delay the end of the renderer', async () => {
    vi.spyOn(HTMLImageElement.prototype, 'decode').mockReturnValue(new Promise(() => undefined));
    const target = document.createElement('div');
    const onError = vi.fn();
    const renderer = new PixiRenderer({ assets, onError });
    const mounting = renderer.mount(target);
    await renderer.destroy();
    await mounting;
    expect(target.childNodes).toHaveLength(0);
    expect(onError).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
});
