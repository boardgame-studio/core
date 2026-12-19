import { conformanceChecks, type RendererSubject } from '@boardgame-studio/renderer-testkit';
import { describe, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { PixiRenderer } from '../../src/index.js';
import { assets, fixtures } from './stage.js';

/** Uses real pointer events on the canvas, at the places that the renderer gives to the browser. */
function createSubject(target: HTMLElement): RendererSubject {
  const find = (id: string) => target.querySelector(`[data-node="${id}"]`);
  const getCanvas = () => {
    const canvas = target.querySelector('canvas');
    if (!canvas) throw new Error('There is no canvas.');
    return page.elementLocator(canvas);
  };
  const getPlace = (id: string) => {
    const element = find(id);
    if (!element) throw new Error(`"${id}" has no place.`);
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2 };
  };
  return {
    renderer: new PixiRenderer({ assets, reducedMotion: false }),
    isShown: (id) => (find(id)?.getBoundingClientRect().width ?? 0) > 0,
    async click(id) {
      await userEvent.click(getCanvas(), { position: getPlace(id) });
    },
    async drag(id, targetId) {
      await userEvent.dragAndDrop(getCanvas(), getCanvas(), {
        sourcePosition: getPlace(id),
        targetPosition: getPlace(targetId),
      });
    },
  };
}

describe('the PixiJS renderer', () => {
  it.each(conformanceChecks)('$name', async ({ run }) => {
    await run(createSubject, fixtures);
  });
});
