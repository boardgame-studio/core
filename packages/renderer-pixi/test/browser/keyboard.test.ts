import adapter from '@boardgame-studio/example-tic-tac-toe/presentation';
import game from '@boardgame-studio/example-tic-tac-toe/rules';
import type { InteractionIntent } from '@boardgame-studio/presentation-contract';
import { LocalRuntime } from '@boardgame-studio/runtime-local';
import { describe, expect, it } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { getFixture, mountRenderer } from './stage.js';

const stage = page.getByTestId('stage');
const button = (name: string) => page.getByRole('button', { name, exact: true });
const focused = () => document.activeElement?.getAttribute('aria-label');

async function mount(name: string) {
  const { screen, previous, model } = getFixture(name);
  const { renderer } = await mountRenderer(screen);
  const intents: InteractionIntent[] = [];
  renderer.onIntent((intent) => intents.push(intent));
  await renderer.render(previous ?? model);
  return { renderer, intents, model: previous ?? model };
}

describe('the keyboard', () => {
  it('plays a whole match of tic-tac-toe', async () => {
    const screen = { width: 1280, height: 720 };
    const { renderer } = await mountRenderer(screen, { animationSpeed: 100 });
    const runtime = new LocalRuntime({
      game,
      adapter,
      renderer,
      screen,
      setup: { players: ['ana', 'boris'], seed: 'keyboard' },
      names: { ana: 'Ana', boris: 'Boris' },
      hidesBetweenPlayers: false,
      onError: (error) => {
        throw error;
      },
    });
    runtime.start();
    await userEvent.tab();
    expect(focused()).toBe('Row 1, column 1, empty');
    await userEvent.keyboard('{ArrowDown}');
    // After each move, the focus goes to a free cell close to the last one.
    for (let move = 1; !runtime.session.result; move++) {
      expect(focused()).toMatch(/empty$/);
      await userEvent.keyboard('{Enter}');
      expect(runtime.session.revision).toBe(move);
      // The first pictures take long without a graphics card.
      await expect
        .poll(
          () =>
            runtime.session.result !== null || runtime.session.activePlayers[0] === runtime.viewer,
          { timeout: 10_000 },
        )
        .toBe(true);
    }
    expect(runtime.session.state.board[3]).toBe('ana');
    await expect.element(page.getByText(/wins|share|Nobody/)).toBeInTheDocument();
    runtime.stop();
  });

  it('shows the focus, and moves it with the arrow keys', async () => {
    await mount('tic-tac-toe-middle');
    await userEvent.tab();
    expect(focused()).toBe('Row 1, column 2, empty');
    await userEvent.keyboard('{ArrowRight}{ArrowDown}');
    expect(focused()).toBe('Row 2, column 3, empty');
    await expect.element(stage).toMatchScreenshot('keyboard-focus');
  });

  it('marks cards, and cannot reach a disabled button', async () => {
    const { intents } = await mount('all-nodes');
    button('5 of hearts').element().focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    const intent = { type: 'select', nodeId: 'hand-5' };
    expect(intents).toEqual([intent, intent]);
    await expect.element(button('4 of hearts')).toHaveAttribute('aria-pressed', 'true');
    await expect.element(button('Disabled')).toHaveAttribute('aria-disabled', 'true');
    await expect.element(button('Disabled')).toHaveAttribute('tabindex', '-1');
    button('Disabled')
      .element()
      .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(intents).toHaveLength(2);
  });

  it('can carry a piece to a target, or stop', async () => {
    const { intents } = await mount('all-nodes');
    button('Piece').element().focus();
    await userEvent.keyboard(' ');
    expect(focused()).toBe('Triangle');
    await userEvent.keyboard('{ArrowRight}');
    expect(focused()).toBe('Circle');
    await expect.element(stage).toMatchScreenshot('keyboard-carry');
    await userEvent.keyboard('{Escape}');
    expect(focused()).toBe('Piece');
    expect(intents).toEqual([]);

    await userEvent.keyboard(' {ArrowRight}{Enter}');
    expect(intents).toEqual([{ type: 'drag-end', nodeId: 'piece', targetId: 'circle' }]);
    await expect.element(page.getByRole('img', { name: 'Circle' })).toBeInTheDocument();
  });

  it('zooms, and follows the focus with the camera', async () => {
    const { renderer } = await mount('tic-tac-toe-middle');
    await userEvent.tab();
    await userEvent.keyboard('++++++');
    const isInside = () => {
      const box = document.activeElement?.getBoundingClientRect();
      const [x, y] = box ? [box.x + box.width / 2, box.y + box.height / 2] : [0, 0];
      return x > 0 && x < 1280 && y > 0 && y < 720;
    };
    for (const key of ['{ArrowDown}', '{ArrowDown}', '{ArrowLeft}', '{ArrowRight}', '{Tab}']) {
      await userEvent.keyboard(key);
      expect(isInside()).toBe(true);
    }
    const overlay = page.getByRole('group', { name: 'Game' }).element();
    expect([overlay.scrollLeft, overlay.scrollTop]).toEqual([0, 0]);
    await userEvent.keyboard('0');
    (document.activeElement as HTMLElement).blur();
    renderer.resize({ width: 1280, height: 720 });
    await expect.element(stage).toMatchScreenshot('tic-tac-toe-middle');
  });
});

describe('a screen reader', () => {
  it('finds names, roles, and changes', async () => {
    const { renderer, model } = await mount('tic-tac-toe-middle');
    await expect.element(page.getByRole('group', { name: 'Game' })).toBeInTheDocument();
    await expect
      .element(page.getByRole('img', { name: 'Row 1, column 1, O of Boris' }))
      .toBeInTheDocument();
    const status = page.getByText('Your turn, Ana');
    await expect.element(status).toHaveAttribute('aria-live', 'polite');
    const element = status.element();
    await renderer.render({ ...model, revision: 3, world: { children: [] } });
    expect(document.contains(element)).toBe(true);
    expect(page.getByRole('button').elements()).toHaveLength(0);
  });

  it('gets elements at the places of the nodes', async () => {
    await mount('tic-tac-toe-middle');
    const box = button('Row 1, column 2, empty').element().getBoundingClientRect();
    expect(box.x).toBeCloseTo(543, 0);
    expect(box.width).toBeCloseTo(194, 0);
  });
});
