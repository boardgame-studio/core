import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { beforeAll, expect, it, onTestFinished } from 'vitest';
import { commands } from 'vitest/browser';
import { Logo } from '../../src/ui/logo.js';

const SHUFFLE = 3600;

beforeAll(async () => {
  const style = document.createElement('style');
  const theme = await commands.readFile('packages/studio/pages/src/theme.css');
  // The fonts are not needed, and an address of a package means nothing to the browser.
  style.textContent = theme.replaceAll(/^@import .*$/gm, '');
  document.head.append(style);
});

/** Shows a logo that loads, and stops it at a time. */
async function showAt(time: number, isPlain: boolean) {
  const place = document.createElement('div');
  document.body.append(place);
  const root = createRoot(place);
  onTestFinished(() => {
    root.unmount();
    place.remove();
  });
  root.render(createElement(Logo, { brand: 'games', isLoading: true, isPlain }));
  await expect.poll(() => place.querySelectorAll('svg').length).toBe(3);
  for (const animation of place.getAnimations({ subtree: true })) {
    animation.pause();

    animation.currentTime = time + SHUFFLE;
  }
  const cards = place.querySelectorAll('.logo-card');
  return [...place.querySelectorAll('svg')]
    .map((card, index) => ({
      index,
      place: Number(getComputedStyle(card).zIndex),
      color: getComputedStyle(cards[index] ?? card).fill,
    }))
    .sort((a, b) => b.place - a.place);
}

it('puts the front card behind the others while it loads', async () => {
  const orders = [];
  for (const time of [0, 1200, 2400, 3600]) {
    orders.push((await showAt(time, false)).map(({ index }) => index));
  }
  expect(orders).toEqual([
    [0, 1, 2],
    [1, 2, 0],
    [2, 0, 1],
    [0, 1, 2],
  ]);
});

it('keeps the front the brightest without color', async () => {
  const probe = document.createElement('i');
  document.body.append(probe);
  onTestFinished(() => {
    probe.remove();
  });
  const light = ['--ink', '--quiet', '--edge'].map((name) => {
    probe.style.color = `var(${name})`;
    return getComputedStyle(probe).color;
  });
  for (const time of [0, 1200, 2400]) {
    expect((await showAt(time, true)).map(({ color }) => color)).toEqual(light);
  }
});
