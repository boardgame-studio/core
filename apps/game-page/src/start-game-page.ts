import { randomAgent } from '@boardgame-studio/game-sdk';
import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import { LocalRuntime } from '@boardgame-studio/runtime-local';
import { getAdapter, getGame, type GameModules } from './game-modules.js';
import { listAdapter } from './list-adapter.js';

/** Plays a match with one person, and with computer players in all other seats. */
export async function startGamePage(modules: GameModules, stage: HTMLElement): Promise<void> {
  try {
    const { manifest, assets } = modules;
    const game = getGame(modules);
    const players = Array.from({ length: game.players.min }, (_item, seat) => `Player ${seat + 1}`);
    const renderer = new PixiRenderer({ label: manifest.name, assets });
    await renderer.mount(stage);
    const getSize = () => ({ width: stage.clientWidth, height: stage.clientHeight });
    const runtime = new LocalRuntime({
      game,
      adapter: getAdapter(modules) ?? listAdapter,
      renderer,
      setup: { players, seed: crypto.randomUUID() },
      screen: getSize(),
      agents: game.getAvailableActions
        ? Object.fromEntries(players.slice(1).map((id) => [id, randomAgent]))
        : {},
      onError: (error) => {
        showError(stage, error);
      },
    });
    runtime.start();
    new ResizeObserver(() => {
      runtime.resize(getSize());
    }).observe(stage);
  } catch (error) {
    showError(stage, error);
  }
}

function showError(stage: HTMLElement, error: unknown): void {
  console.error(error);
  const message = document.createElement('pre');
  message.setAttribute('role', 'alert');
  message.style.cssText = 'margin: 0; padding: 16px; white-space: pre-wrap; color: #ba2525';
  message.textContent = error instanceof Error ? error.message : String(error);
  stage.replaceChildren(message);
}
