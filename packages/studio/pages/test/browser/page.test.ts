import { afterEach, expect, it } from 'vitest';
import { commands } from 'vitest/browser';

let cleanUp: () => void = () => undefined;
afterEach(() => {
  cleanUp();
});

it('scrolls a long page with hidden labels, and never the window', async () => {
  // Vitest leaves out imported styles.
  const style = document.createElement('style');
  style.textContent = await commands.readFile('packages/studio/pages/src/style.css');
  document.head.append(style);
  const studio = document.createElement('div');
  studio.className = 'studio';
  studio.innerHTML = `<header class="header">Bar</header>
    <main class="page"><div style="height: 5000px"></div>
    <span style="position: absolute">For screen readers</span></main>`;
  document.body.append(studio);
  cleanUp = () => {
    studio.remove();
    style.remove();
  };
  const page = studio.querySelector('.page');
  expect(page?.scrollHeight).toBeGreaterThan(5000);
  expect(document.documentElement.scrollHeight).toBe(document.documentElement.clientHeight);
});
