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

/** What the local server loads from the game folder. */
export interface GameModules {
  readonly manifest: GameManifest;
  readonly rules: Readonly<Record<string, unknown>>;
  readonly presentation: Readonly<Record<string, unknown>> | null;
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
 * Returns the renderer of the game. A presentation adapter becomes a renderer through the scene
 * toolkit, and a game without a picture gets a list of its commands.
 */
export function getRenderer({ manifest, presentation }: GameModules): AnyRenderer {
  if (!presentation) return createSceneRenderer(listAdapter);
  const value = presentation.default;
  const file = manifest.presentation ?? '';
  if (isObject(value) && typeof value.protocol === 'number') {
    if (value.protocol !== RENDERER_PROTOCOL_VERSION || typeof value.start !== 'function') {
      throw new PlatformError(
        'INVALID_MODULE',
        `The renderer in "${file}" speaks version ${String(value.protocol)} of the renderer protocol, and this Studio speaks version ${String(RENDERER_PROTOCOL_VERSION)}.`,
      );
    }
    return value as unknown as AnyRenderer;
  }
  if (isObject(value) && typeof value.buildScene === 'function') {
    return createSceneRenderer(value as unknown as AnyAdapter);
  }
  throw noDefault(file, 'a renderer from "defineRenderer", or a presentation adapter');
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
