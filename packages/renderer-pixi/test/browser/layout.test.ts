import type { GamePresentationModel } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { getFixture, mountRenderer } from './stage.js';

const DESKTOP = { width: 1000, height: 700 };
const PHONE = { width: 390, height: 844 };

/** The panels of a fixture, with nothing behind them. */
function getPanels(name: string): GamePresentationModel {
  const { model } = getFixture(name);
  return { ...model, world: { background: '#20303c', children: [] } };
}

describe('the layout of the screen', () => {
  it('follows the size of the window', async () => {
    const { renderer } = await mountRenderer(DESKTOP);
    await renderer.render(getPanels('all-nodes'));
    await page.viewport(PHONE.width, PHONE.height);
    renderer.resize(PHONE);
    await expect.element(page.getByTestId('stage')).toMatchScreenshot('layout-phone');
    await page.viewport(DESKTOP.width, DESKTOP.height);
    renderer.resize(DESKTOP);
    await expect.element(page.getByTestId('stage')).toMatchScreenshot('layout-desktop');
  });

  it('makes a button as large as its text', async () => {
    const { renderer } = await mountRenderer(PHONE);
    const show = (text: string): GamePresentationModel => ({
      version: 1,
      revision: 0,
      world: { background: '#20303c', children: [] },
      screen: {
        panels: [
          {
            kind: 'container',
            id: 'row',
            layout: 'row',
            anchor: 'bottom',
            margin: 10,
            gap: 10,
            children: [
              { kind: 'button', id: 'a', text },
              { kind: 'button', id: 'b', text: 'Next', tone: 'primary' },
            ],
          },
        ],
      },
    });
    await renderer.render(show('A'));
    await renderer.render(show('A much longer text'));
    await expect.element(page.getByTestId('stage')).toMatchScreenshot('layout-button');
  });
});
