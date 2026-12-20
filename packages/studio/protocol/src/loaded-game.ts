import {
  findAgents,
  PlatformError,
  type AnyAgent,
  type DescribeEvent,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type GameManifest,
} from '@boardgame-studio/sdk';
import { RENDERER_PROTOCOL_VERSION, type GameRenderer } from '@boardgame-studio/renderer-protocol';

/** A loader knows no game, so it knows nothing about their types either. */
export type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;
export type AnyRenderer<Host = unknown> = GameRenderer<unknown, GameCommand, GameEvent, Host>;

type Module = Readonly<Record<string, unknown>>;

/** The modules of a game, as a loader imports them: from a folder, and later from a bundle. */
export interface GameModuleSet {
  readonly manifest: GameManifest;
  /** The module of `rules` in `game.json`. */
  readonly rules: Module;
  /** The module of `agents` in `game.json`, or `null` when the game has none. */
  readonly agents: Module | null;
}

/** A game that is ready to play: every loader gives the same description. */
export interface LoadedGame {
  readonly manifest: GameManifest;
  readonly game: AnyGame;
  /** The exported computer players, by their export names. */
  readonly agents: ReadonlyMap<string, AnyAgent>;
  /** The words of the game for the log of moves, or `null` for the default words. */
  readonly describeEvent: DescribeEvent | null;
  /** What the developer should know, such as how to move to a newer `game.json`. */
  readonly notices: readonly string[];
}

/**
 * Checks the modules of a game and describes it. The dev server, `bgs play` and later the bundle
 * loader all use it, so a game is refused for the same reasons everywhere.
 *
 * Throws a `PlatformError` with the code `INVALID_MODULE` that names the file and what it lacks.
 */
export function checkGame({ manifest, rules, agents }: GameModuleSet): LoadedGame {
  const game = rules.default;
  if (!isObject(game) || typeof game.setup !== 'function') {
    throw invalid(
      `The default export of "${manifest.rules}" must be the game definition from "defineGame".`,
    );
  }
  const { id } = game as unknown as AnyGame;
  if (manifest.id !== undefined && manifest.id !== id) {
    throw invalid(
      `game.json names the game "${manifest.id}", and its rules name it "${id}". Make them the same.`,
    );
  }
  const notices =
    manifest.manifestVersion === 1
      ? [
          `game.json uses version 1. Set "manifestVersion" to 2, and add "id": ${JSON.stringify(id)}.`,
        ]
      : [];
  const { describeEvent } = rules;
  return {
    manifest,
    game: game as unknown as AnyGame,
    notices,
    agents: findAgents(agents ?? {}),
    describeEvent: typeof describeEvent === 'function' ? (describeEvent as DescribeEvent) : null,
  };
}

/**
 * Checks the module of a client of `game.json`, and returns its renderer. `name` is the name of the
 * client, for the message. Throws a `PlatformError` with the code `INVALID_MODULE`.
 */
export function checkRenderer<Host = unknown>(name: string, module: Module): AnyRenderer<Host> {
  const value = module.default;
  const source = `the client "${name}"`;
  if (!isObject(value) || typeof value.protocol !== 'number') {
    throw invalid(`The default export of ${source} must be a renderer from "defineRenderer".`);
  }
  if (value.protocol !== RENDERER_PROTOCOL_VERSION || typeof value.start !== 'function') {
    // Version 2 (ADR 12) added command IDs, remaining time and pending commands.
    const change =
      value.protocol === 1
        ? ' Version 2 gives each command an ID, sends `remainingMs` in place of `deadline`, and makes every update a snapshot. Build the client again with the current kit or `defineRenderer`.'
        : '';
    throw invalid(
      `The client "${name}" speaks version ${String(value.protocol)} of the renderer protocol, and this Studio speaks version ${String(RENDERER_PROTOCOL_VERSION)}.${change}`,
    );
  }
  return value as unknown as AnyRenderer<Host>;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function invalid(message: string): PlatformError {
  return new PlatformError('INVALID_MODULE', message);
}
