import { PlatformError, type GameManifest } from '@boardgame-studio/sdk';
import type { BrowserHost } from '@boardgame-studio/renderer-protocol';
import {
  checkRenderer,
  type AnyGame,
  type AnyRenderer as AnyRendererOf,
} from '@boardgame-studio/studio-protocol';
import { listRenderer } from './list-renderer.js';

export type { AnyGame };
export type AnyRenderer = AnyRendererOf<BrowserHost>;

/** A renderer from `game.json`. Its code loads only when the page uses it. */
interface RendererModule {
  readonly name: string;
  readonly kind: 'browser' | 'terminal';
  readonly load: () => Promise<Readonly<Record<string, unknown>>>;
}

/** What the local server loads from the game folder. */
export interface GameModules {
  readonly manifest: GameManifest;
  readonly rules: Readonly<Record<string, unknown>>;
  /** The renderers in the order of `game.json`. The first one is the default. */
  readonly renderers: readonly RendererModule[];
  readonly bots: Readonly<Record<string, unknown>> | null;
  readonly tutorial?: Readonly<Record<string, unknown>> | null;
  /** Loads what the reports of the game track. Only the analysis of a replay needs it. */
  readonly metrics?: (() => Promise<Readonly<Record<string, unknown>>>) | null;
  /** The address of a module that serves the bots in a worker, when the game has bots. */
  readonly botWorker?: string | null;
  /** The address of each asset by its ID. */
  readonly assets: Readonly<Record<string, string>>;
}

/**
 * Loads a renderer by its name, or the default one that runs in a browser for `null`. A game
 * without a renderer gets a list of its commands.
 */
export async function loadRenderer(
  { renderers }: GameModules,
  name: string | null = null,
): Promise<AnyRenderer> {
  const chosen = renderers.find(
    (renderer) => renderer.kind === 'browser' && (name === null || renderer.name === name),
  );
  if (name !== null && !chosen) {
    throw new PlatformError(
      'UNKNOWN_RENDERER',
      `This game has no renderer "${name}" that runs in a browser.`,
    );
  }
  if (!chosen) {
    if (renderers.length > 0) {
      throw new PlatformError(
        'NO_BROWSER_RENDERER',
        `The renderers of this game do not run in a browser: ${renderers.map(({ name }) => `"${name}"`).join(', ')}.`,
      );
    }
    return listRenderer;
  }
  return checkRenderer<BrowserHost>(chosen.name, await chosen.load());
}
