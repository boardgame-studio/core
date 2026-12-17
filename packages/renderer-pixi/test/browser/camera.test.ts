import { describe, expect, it, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { getFixture, mountRenderer } from './stage.js';

const fixture = getFixture('tic-tac-toe-middle');
const stage = page.getByTestId('stage');

function wheel(target: Element, deltaY: number, x: number, y: number): boolean {
  const event = new WheelEvent('wheel', {
    deltaY,
    clientX: x,
    clientY: y,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

async function mountBoard() {
  const { renderer, stage: element } = await mountRenderer(fixture.screen);
  await renderer.render(fixture.model);
  const canvas = element.querySelector('canvas');
  if (!canvas) throw new Error('There is no canvas.');
  return { renderer, canvas };
}

describe('the camera', () => {
  it('moves with the wheel and the mouse, while the panels stay', async () => {
    const { renderer, canvas } = await mountBoard();
    // The middle of the top left cell.
    expect(wheel(canvas, -400, 430, 187)).toBe(true);
    await userEvent.dragAndDrop(stage, stage, {
      sourcePosition: { x: 700, y: 400 },
      targetPosition: { x: 600, y: 300 },
      steps: 5,
    });
    // Away from the board, so that nothing shows feedback.
    await userEvent.hover(stage, { position: { x: 5, y: 715 } });
    await expect.element(stage).toMatchScreenshot('camera-moved');

    // A new model keeps the camera.
    await renderer.render({ ...fixture.model, revision: 99 });
    await expect.element(stage).toMatchScreenshot('camera-moved');

    renderer.showWholeBoard();
    await userEvent.hover(stage, { position: { x: 5, y: 700 } });
    await expect.element(stage).toMatchScreenshot('tic-tac-toe-middle');
  });

  it('lets the page scroll when the board cannot move', async () => {
    const { renderer, canvas } = await mountBoard();
    await renderer.render({ ...fixture.model, world: { children: [] } });
    expect(wheel(canvas, 100, 400, 400)).toBe(false);
  });

  it('listens to nothing after the end', async () => {
    const { renderer, canvas } = await mountBoard();
    await renderer.destroy();
    const onError = vi.fn();
    window.addEventListener('error', onError, { once: true });
    expect(wheel(canvas, 100, 400, 400)).toBe(false);
    expect(onError).not.toHaveBeenCalled();
    window.removeEventListener('error', onError);
  });
});
