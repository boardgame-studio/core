import {
  PlatformError,
  type DescribeEvent,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameManifest,
} from '@boardgame-studio/game-sdk';
import type { GamePresentationAdapter } from '@boardgame-studio/presentation-sdk';
import {
  RENDERER_PROTOCOL_VERSION,
  type BrowserHost,
  type GameRenderer,
} from '@boardgame-studio/renderer-protocol';
import { createSceneRenderer } from '@boardgame-studio/scene-renderer';
import { listAdapter } from './list-adapter.js';

/** The page knows no game, so it knows nothing about their types either. */
export type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
export type AnyAdapter = GamePresentationAdapter<unknown, GameCommand, GameEvent, unknown>;
export type AnyRenderer = GameRenderer<unknown, GameCommand, GameEvent, BrowserHost>;

/** A renderer from `game.json`. Its code loads only when the page uses it. */
export interface RendererModule {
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
  readonly agents: Readonly<Record<string, unknown>> | null;
  /** The address of each asset by its ID. */
  readonly assets: Readonly<Record<string, string>>;
}

export function getGame({ manifest, rules }: GameModules): AnyGame {
  const game = rules.default;
  if (!isObject(game) || typeof game.setup !== 'function') {
    throw noDefault(manifest.rules, 'the game definition from "defineGame"');
  }
  return game as unknown as AnyGame;
}

/**
 * Loads a renderer by its name, or the default one that runs in a browser for `null`. A
 * presentation adapter becomes a renderer through the scene toolkit, and a game without a renderer
 * gets a list of its commands.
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
    return createSceneRenderer(listAdapter);
  }
  const value = (await chosen.load()).default;
  const source = `the renderer "${chosen.name}"`;
  if (isObject(value) && typeof value.protocol === 'number') {
    if (value.protocol !== RENDERER_PROTOCOL_VERSION || typeof value.start !== 'function') {
      throw new PlatformError(
        'INVALID_MODULE',
        `${capitalize(source)} speaks version ${String(value.protocol)} of the renderer protocol, and this Studio speaks version ${String(RENDERER_PROTOCOL_VERSION)}.`,
      );
    }
    return value as unknown as AnyRenderer;
  }
  if (isObject(value) && typeof value.buildScene === 'function') {
    return createSceneRenderer(value as unknown as AnyAdapter);
  }
  throw new PlatformError(
    'INVALID_MODULE',
    `The default export of ${source} must be a renderer from "defineRenderer", or a presentation adapter.`,
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Returns the words of the game for the log of moves, or `null` to use the default words. */
export function getDescribeEvent({ rules }: GameModules): DescribeEvent | null {
  const { describeEvent } = rules;
  return typeof describeEvent === 'function' ? (describeEvent as DescribeEvent) : null;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function noDefault(file: string, expected: string): PlatformError {
  return new PlatformError(
    'INVALID_MODULE',
    `The default export of "${file}" must be ${expected}.`,
  );
}
