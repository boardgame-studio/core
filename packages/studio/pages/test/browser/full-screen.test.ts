import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, onTestFinished, vi } from 'vitest';
import { commands, page, userEvent } from 'vitest/browser';
import { FullScreenButton } from '../../src/full-screen.js';

/** A match with its bar and its tools, on a page with only the style of the tools. */
async function open(request: () => Promise<void>) {
  vi.spyOn(document.documentElement, 'requestFullscreen').mockImplementation(request);
  const style = document.createElement('style');
  style.textContent = await commands.readFile('packages/studio/pages/dist/tools.css');
  document.head.append(style);
  const place = document.createElement('div');
  document.body.append(place);
  const root = createRoot(place);
  const show = (hasBar = true) => {
    root.render(
      createElement(
        'div',
        null,
        hasBar &&
          createElement(
            'header',
            { className: 'match-bar' },
            createElement('p', null, 'The bar'),
            createElement(FullScreenButton),
          ),
        createElement('aside', { className: 'side' }, 'The tools'),
      ),
    );
  };
  onTestFinished(() => {
    root.unmount();
    place.remove();
    style.remove();
    vi.restoreAllMocks();
  });
  show();
  await page.getByRole('button', { name: 'Full screen' }).click();
  return { show };
}

const bar = page.getByText('The bar');
const tools = page.getByText('The tools');
const tongue = page.getByRole('button', { name: 'Show the bar' });

it('leaves only the game, and a tongue that shows the bar again', async () => {
  // A window of the tests must not cover the screen, so the browser refuses it here.
  await open(() => Promise.reject(new Error('Not here.')));
  await expect.element(bar).not.toBeVisible();
  await expect.element(tools).not.toBeVisible();
  await tongue.click();
  await expect.element(bar).toBeVisible();
  await expect.element(tools).not.toBeVisible();
  await page.getByRole('button', { name: 'Hide the bar' }).click();
  await expect.element(bar).not.toBeVisible();
  await tongue.click();
  await page.getByRole('button', { name: 'Leave full screen' }).click();
  await expect.element(tools).toBeVisible();
  await expect.element(tongue).not.toBeInTheDocument();
});

it('ends with Escape, and together with the bar', async () => {
  const { show } = await open(() => Promise.reject(new Error('Not here.')));
  await expect.element(tools).not.toBeVisible();
  await userEvent.keyboard('{Escape}');
  await expect.element(tools).toBeVisible();
  await page.getByRole('button', { name: 'Full screen' }).click();
  await expect.element(tools).not.toBeVisible();
  show(false);
  await expect.element(tools).toBeVisible();
});

it('ends when the browser ends it', async () => {
  let element: Element | null = document.documentElement;
  vi.spyOn(document, 'fullscreenElement', 'get').mockImplementation(() => element);
  await open(() => Promise.resolve());
  await expect.element(tools).not.toBeVisible();
  element = null;
  document.dispatchEvent(new Event('fullscreenchange'));
  await expect.element(tools).toBeVisible();
});
