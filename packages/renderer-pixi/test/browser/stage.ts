import type { PresentationFixture, Size } from '@boardgame-studio/presentation-contract';
import '@fontsource/dejavu-sans/400.css';
import '@fontsource/dejavu-sans/700.css';
import { onTestFinished } from 'vitest';
import { page } from 'vitest/browser';
import { PixiRenderer, type PixiRendererOptions } from '../../src/index.js';

const files = import.meta.glob<PresentationFixture>(
  '../../../presentation-contract/fixtures/*.json',
  { eager: true, import: 'default' },
);

const assetFiles = import.meta.glob<string>('../../../presentation-contract/fixtures/assets/**/*', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** The address of each asset that the fixtures use. A folder has the assets of a plugin. */
export const assets = Object.fromEntries(
  Object.entries(assetFiles).map(([file, url]) => [
    file.replace(/^.*\/assets\/|\.\w+$/g, '').replace('/', ':'),
    url,
  ]),
);

export const fixtures = Object.fromEntries(
  Object.entries(files).map(([file, fixture]) => [file.replace(/^.*\/|\.json$/g, ''), fixture]),
);

export function getFixture(name: string): PresentationFixture {
  const fixture = fixtures[name];
  if (!fixture) throw new Error(`There is no fixture "${name}".`);
  return fixture;
}

/** Mounts a renderer that fills the page. Everything disappears after the test. */
export async function mountRenderer(
  size: Size,
  options: PixiRendererOptions = {},
): Promise<{ readonly renderer: PixiRenderer; readonly stage: HTMLElement }> {
  // The same font on every computer, so that the pictures are comparable.
  const fontFamily = 'DejaVu Sans';
  await Promise.all(
    ['', 'bold '].map((weight) => document.fonts.load(`${weight}16px ${fontFamily}`)),
  );
  await page.viewport(size.width, size.height);
  const stage = document.createElement('div');
  stage.dataset.testid = 'stage';
  stage.style.cssText = 'position: fixed; inset: 0';
  document.body.append(stage);
  const renderer = new PixiRenderer({ fontFamily, assets, ...options });
  onTestFinished(async () => {
    await renderer.destroy();
    stage.remove();
  });
  await renderer.mount(stage);
  return { renderer, stage };
}
