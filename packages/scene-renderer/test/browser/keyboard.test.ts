import adapter from '@boardgame-studio/example-tic-tac-toe/presentation';
import game from '@boardgame-studio/example-tic-tac-toe/rules';
import { startBrowserMatch } from '@boardgame-studio/runtime-local';
import { describe, expect, it, onTestFinished } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import { createSceneRenderer } from '../../src/index.js';

const focused = () => document.activeElement?.getAttribute('aria-label');

describe('the keyboard', () => {
  it('plays a whole match of tic-tac-toe through the protocol', async () => {
    await page.viewport(1280, 720);
    const element = document.createElement('div');
    element.style.cssText = 'position: fixed; inset: 0';
    document.body.append(element);
    const match = await startBrowserMatch(
      {
        game,
        setup: { players: ['ana', 'boris'], seed: 'keyboard' },
        names: { ana: 'Ana', boris: 'Boris' },
        hidesBetweenPlayers: false,
        onError: (error) => {
          throw error;
        },
      },
      createSceneRenderer(adapter),
      {
        element,
        label: 'Tic-tac-toe',
        assets: {},
        getAnimationSpeed: () => 100,
        reportNotice: () => undefined,
      },
    );
    onTestFinished(async () => {
      await match.stop();
      element.remove();
    });
    const { runtime } = match;
    // The first picture takes long without a graphics card.
    await expect
      .poll(() => document.querySelector('[aria-label$="empty"]'), { timeout: 10_000 })
      .not.toBeNull();
    await userEvent.tab();
    expect(focused()).toBe('Row 1, column 1, empty');
    await userEvent.keyboard('{ArrowDown}');
    // After each move, the focus goes to a free cell close to the last one.
    for (let move = 1; !runtime.session.result; move++) {
      expect(focused()).toMatch(/empty$/);
      await userEvent.keyboard('{Enter}');
      await expect.poll(() => runtime.session.revision).toBe(move);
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
  });
});
