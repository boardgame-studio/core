import { randomAgent } from '@boardgame-studio/game-sdk';
import { PixiRenderer, type PixiRendererOptions } from '@boardgame-studio/renderer-pixi';
import { LocalRuntime } from '@boardgame-studio/runtime-local';
import type { LoadedGame } from './games.js';

const NAMES = ['Ana', 'Boris', 'Ceca', 'Dejan', 'Ema', 'Filip', 'Goran', 'Hana'];

export interface TableOptions extends Pick<PixiRendererOptions, 'animationSpeed'> {
  /** The first seats are for people, and the others for computer players. */
  readonly people: number;
  readonly playerCount: number;
  readonly seed: string;
  readonly options?: unknown;
  readonly agentDelay?: number;
  readonly onError: (error: unknown) => void;
}

/** Starts a match inside an element of the page. */
export async function openTable(
  stage: HTMLElement,
  { manifest, rules, adapter, assets }: LoadedGame,
  { people, playerCount, seed, options, agentDelay, animationSpeed, onError }: TableOptions,
) {
  const players = Array.from({ length: playerCount }, (_item, seat) => `player-${seat + 1}`);
  const renderer = new PixiRenderer({
    label: manifest.name,
    assets,
    ...(animationSpeed !== undefined && { animationSpeed }),
  });
  await renderer.mount(stage);
  const getSize = () => ({ width: stage.clientWidth, height: stage.clientHeight });
  const runtime = new LocalRuntime({
    game: rules,
    adapter,
    renderer,
    setup: { players, seed, ...(options !== undefined && { options }) },
    screen: getSize(),
    names: Object.fromEntries(players.map((id, seat) => [id, NAMES[seat] ?? id])),
    agents: Object.fromEntries(players.slice(people).map((id) => [id, randomAgent])),
    hidesBetweenPlayers: manifest.capabilities.includes('hidden-information'),
    ...(agentDelay !== undefined && { agentDelay }),
    onError,
  });
  runtime.start();
  const observer = new ResizeObserver(() => {
    runtime.resize(getSize());
  });
  observer.observe(stage);
  return {
    renderer,
    runtime,
    async close(): Promise<void> {
      observer.disconnect();
      runtime.stop();
      await renderer.destroy();
    },
  };
}
