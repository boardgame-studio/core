import { describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import { fixtures, mountRenderer } from './stage.js';

/** After a change that you want, run `pnpm test:browser -u` and look at the new pictures. */
describe('the picture of', () => {
  it.each(Object.entries(fixtures))('%s', async (name, { screen, model }) => {
    const { renderer } = await mountRenderer(screen);
    await renderer.render(model);
    await expect.element(page.getByTestId('stage')).toMatchScreenshot(name);
  });
});
