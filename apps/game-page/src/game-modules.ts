import {
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameManifest,
} from '@boardgame-studio/game-sdk';
import type { GamePresentationAdapter } from '@boardgame-studio/presentation-sdk';

/** The page knows no game, so it knows nothing about their types either. */
export type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
export type AnyAdapter = GamePresentationAdapter<unknown, GameCommand, GameEvent, unknown>;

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

/** Returns `null` for a game without a picture. */
export function getAdapter({ manifest, presentation }: GameModules): AnyAdapter | null {
  if (!presentation) return null;
  const adapter = presentation.default;
  if (!isObject(adapter) || typeof adapter.buildScene !== 'function') {
    throw noDefault(manifest.presentation ?? '', 'the presentation adapter');
  }
  return adapter as unknown as AnyAdapter;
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
