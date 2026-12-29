import { defineRenderer, type BrowserHost } from '@boardgame-studio/renderer-protocol';
import { beforeEach, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { checkPhone } from '../../src/index.js';

/** Shows the view as HTML. */
const renderer = defineRenderer<string, never, never, BrowserHost>({
  start: (host, session) => {
    const remove = session.onMessage((message) => {
      if (message.type !== 'update') return;
      host.element.innerHTML = message.view;
      session.reportShown(message.revision);
    });
    return Promise.resolve({
      stop: () => {
        remove();
        host.element.replaceChildren();
        return Promise.resolve();
      },
    });
  },
});

const BUTTON = '<button style="width: 100px; height: 44px">Bid</button>';
const check = (...views: string[]) =>
  checkPhone(
    renderer,
    views.map((view) => ({ view })),
  );
const long = (style: string) =>
  `<div style="height: 100%; ${style}"><p style="height: 900px">Cards</p>${BUTTON}</div>`;

describe('the check for a phone', () => {
  beforeEach(() => page.viewport(360, 640));

  it('passes a table that scrolls by itself', async () => {
    await check(BUTTON, long('overflow: auto'));
  });

  it('fails when a part cannot be reached, also when the overflow is hidden', async () => {
    await expect(check(BUTTON, long(''))).rejects.toThrow(
      /\(update 2\)[^]*<button> "Bid" cannot be reached by scrolling/,
    );
    await expect(check(long('overflow: hidden'))).rejects.toThrow(/cannot be reached/);
  });

  it('fails when something goes over the side', async () => {
    await expect(check('<p style="width: 500px">Scores</p>')).rejects.toThrow(
      /"Scores" goes over the side/,
    );
  });

  it('lets a row scroll to the side', async () => {
    await check(
      `<div style="display: flex; overflow-x: auto">${'<p style="flex: none; width: 200px">Card</p>'.repeat(4)}</div>`,
    );
  });

  it('fails for a button that is too small, and leaves hidden texts alone', async () => {
    const hidden =
      '<p style="position: absolute; left: -900px; width: 1px; height: 1px; overflow: hidden">Ana moved.</p>';
    await expect(check(`${hidden}<button style="height: 20px">Bid</button>`)).rejects.toThrow(
      /"Bid" is \d+ × 20 pixels/,
    );
    await check(hidden + BUTTON);
  });

  it('asks for the size of the page, which the styles depend on', async () => {
    await page.viewport(800, 640);
    await expect(check(BUTTON)).rejects.toThrow(/page\.viewport\(360, 640\)/);
  });
});
