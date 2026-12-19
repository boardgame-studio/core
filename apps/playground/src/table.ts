import { randomAgent } from '@boardgame-studio/game-sdk';
import { PixiRenderer } from '@boardgame-studio/renderer-pixi';
import { startBrowserMatch } from '@boardgame-studio/runtime-local';
import { createSceneRenderer } from '@boardgame-studio/scene-renderer';
import type { LoadedGame } from './games.js';

const NAMES = ['Ana', 'Boris', 'Ceca', 'Dejan', 'Ema', 'Filip', 'Goran', 'Hana'];

export interface TableOptions {
  /** The first seats are for people, and the others for computer players. */
  readonly people: number;
  readonly playerCount: number;
  readonly seed: string;
  readonly options?: unknown;
  readonly agentDelay?: number;
  /** How fast animations run. 1 is normal. */
  readonly animationSpeed?: number;
  readonly onError: (error: unknown) => void;
}

/** Starts a match inside an element of the page. */
export async function openTable(
  stage: HTMLElement,
  { manifest, rules, adapter, assets }: LoadedGame,
  { people, playerCount, seed, options, agentDelay, animationSpeed = 1, onError }: TableOptions,
) {
  const players = Array.from({ length: playerCount }, (_item, seat) => `player-${seat + 1}`);
  const names = Object.fromEntries(players.map((id, seat) => [id, NAMES[seat] ?? id]));
  let drawer: PixiRenderer | null = null;
  const renderer = createSceneRenderer(adapter, {
    createDrawer: ({ label, assets: urls }) => {
      drawer = new PixiRenderer({ label, assets: urls });
      return drawer;
    },
  });
  // The cover between two people, while the device changes hands.
  const cover = document.createElement('div');
  cover.className = 'hand-over';
  cover.hidden = true;
  const coverText = document.createElement('p');
  const ready = document.createElement('button');
  ready.type = 'button';
  ready.textContent = 'Ready';
  cover.append(coverText, ready);

  let isStarted = false;
  const match = await startBrowserMatch(
    {
      game: rules,
      setup: { players, seed, ...(options !== undefined && { options }) },
      names,
      agents: Object.fromEntries(players.slice(people).map((id) => [id, randomAgent])),
      hidesBetweenPlayers: manifest.capabilities.includes('hidden-information'),
      ...(agentDelay !== undefined && { agentDelay }),
      // The first changes come before the match is returned.
      onChange: () => {
        if (isStarted) updateCover();
      },
      onError,
    },
    renderer,
    {
      element: stage,
      label: manifest.name,
      assets,
      getAnimationSpeed: () => animationSpeed,
      reportNotice: (message) => {
        console.warn(message);
      },
    },
  );
  const { runtime } = match;
  stage.append(cover);
  function updateCover() {
    const next = runtime.nextViewer;
    cover.hidden = next === null;
    coverText.textContent = next === null ? '' : `Pass the device to ${names[next] ?? next}`;
  }
  ready.addEventListener('click', () => {
    runtime.takeDevice();
  });
  isStarted = true;
  updateCover();
  return {
    runtime,
    /** Shows the whole board again, after the player has zoomed or moved it. */
    showWholeBoard() {
      drawer?.showWholeBoard();
    },
    async close(): Promise<void> {
      await match.stop();
      cover.remove();
    },
  };
}
