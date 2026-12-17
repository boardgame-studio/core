import type { GameRenderer, PresentationFixture } from '@boardgame-studio/presentation-contract';
import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import { find } from './page.js';

const files = import.meta.glob<PresentationFixture>(
  '../../../packages/presentation-contract/fixtures/*.json',
  { eager: true, import: 'default' },
);
const fixtures = new Map(
  Object.entries(files).map(([file, fixture]) => [file.replace(/^.*\/|\.json$/g, ''), fixture]),
);

const stage = find('#stage', HTMLElement);
const select = find('#fixture', HTMLSelectElement);
const lastIntent = find('#last-intent', HTMLOutputElement);

select.append(...[...fixtures.keys()].map((name) => new Option(name)));
select.value = decodeURIComponent(location.hash.slice(1)) || 'all-nodes';

const assetFiles = import.meta.glob<string>(
  '../../../packages/presentation-contract/fixtures/assets/**/*',
  { eager: true, query: '?url', import: 'default' },
);
const assets = Object.fromEntries(
  Object.entries(assetFiles).map(([file, url]) => [
    file.replace(/^.*\/assets\/|\.\w+$/g, '').replace('/', ':'),
    url,
  ]),
);

const pixi = new PixiRenderer({ assets });
const renderer: GameRenderer<HTMLElement> = pixi;
renderer.onIntent((intent) => {
  lastIntent.textContent = JSON.stringify(intent);
});
await renderer.mount(stage);
new ResizeObserver(() => {
  renderer.resize({ width: stage.clientWidth, height: stage.clientHeight });
}).observe(stage);

async function show(): Promise<void> {
  const fixture = fixtures.get(select.value);
  if (!fixture) return;
  if (fixture.previous) await renderer.render(fixture.previous);
  await renderer.render(fixture.model, fixture.effect);
}

select.addEventListener('change', () => {
  location.hash = encodeURIComponent(select.value);
  void show();
});
find('#replay', HTMLButtonElement).addEventListener('click', () => void show());
find('#fit', HTMLButtonElement).addEventListener('click', () => {
  pixi.showWholeBoard();
});
await show();
