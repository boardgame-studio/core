import { PlatformError, z } from '@boardgame-studio/game-sdk';
import type { GameInfo, ToGame } from '@boardgame-studio/studio-protocol';
import { getAgents } from './agents.js';
import { getAdapter, getGame, type AnyGame, type GameModules } from './game-modules.js';
import { listAdapter } from './list-adapter.js';
import {
  openMatchTable,
  prepareMatch,
  type MatchTable,
  type MatchTableOptions,
  type PreparedMatch,
  type StartMessage,
} from './match-table.js';
import { StudioLink } from './studio-link.js';

export interface GamePageOptions {
  /** Where the game appears. */
  readonly stage: HTMLElement;
  readonly studioOrigin: string;
  /** The git commit of the code on this page, or `null` when it is not known exactly. */
  readonly commit: string | null;
  /** Loads the code of the game. It can have mistakes. */
  readonly load: () => Promise<GameModules>;
  /** Reports mistakes in the code that the local server finds. They say more than `load` does. */
  readonly onBuildError: (listener: (message: string) => void) => void;
}

/** Loads the game, and then does what the Studio says. */
export async function openGamePage(options: GamePageOptions): Promise<void> {
  const { stage, studioOrigin, commit, load, onBuildError } = options;
  const link = new StudioLink(studioOrigin);
  const fail = (error: unknown) => {
    console.error(error);
    const isError = error instanceof Error;
    link.send({
      type: 'failed',
      message: isError ? error.message : String(error),
      stack: isError ? (error.stack ?? null) : null,
    });
  };

  const buildErrors: string[] = [];
  onBuildError((message) => {
    buildErrors.push(message);
    link.send({ type: 'failed', message, stack: null });
  });
  let start: (message: StartMessage) => Promise<void> = () => Promise.resolve();
  let table: MatchTable | null = null;
  const leave = async () => {
    const old = table;
    table = null;
    await old?.close();
  };

  /** Opening and closing take time, so each message waits for the one before. */
  let work = Promise.resolve();
  link.onMessage((message) => {
    if (message.type === 'ping') {
      link.send({ type: 'pong' });
      return;
    }
    work = work.then(() => handle(message)).catch(fail);
  });
  const handle = async (message: Exclude<ToGame, { type: 'ping' }>) => {
    switch (message.type) {
      case 'start':
        await start(message);
        return;
      case 'leave':
        await leave();
        link.send({ type: 'match', match: null });
        return;
      case 'view':
        table?.setViewer(message.viewer);
        return;
      case 'undo':
        table?.undo();
        return;
      case 'pause':
        table?.setPaused(message.isPaused);
        return;
      case 'command': {
        const { id, player, command } = message;
        const problem = table
          ? table.submit(player, command)
          : { code: 'NO_MATCH', message: 'There is no match.' };
        link.send({ type: 'answer', id, problem });
      }
    }
  };

  try {
    const modules = await load();
    const game = getGame(modules);
    const agents = getAgents(game, modules);
    const tableOptions: MatchTableOptions = {
      stage,
      label: modules.manifest.name,
      commit,
      game,
      adapter: getAdapter(modules) ?? listAdapter,
      agents,
      assets: modules.assets,
      onChange: (match) => {
        link.send({ type: 'match', match });
      },
      onNotice: (message) => {
        link.send({ type: 'notice', message });
      },
      onError: fail,
    };
    start = async (message) => {
      let prepared: PreparedMatch;
      try {
        prepared = prepareMatch(tableOptions, message);
      } catch (error) {
        // Wrong settings are not a bug of the game, and the match before can continue.
        if (error instanceof PlatformError && error.code !== 'GAME_CODE_FAILED') {
          link.send({ type: 'refused', message: error.message, hasMatch: table !== null });
          return;
        }
        await leave();
        link.send({ type: 'started' });
        throw error;
      }
      await leave();
      link.send({ type: 'started' });
      if (prepared.notice !== null) link.send({ type: 'notice', message: prepared.notice });
      table = await openMatchTable(tableOptions, prepared, message);
    };
    link.send({ type: 'ready', game: describeGame(game, [...agents.keys()]) });
  } catch (error) {
    // The browser says only that a module is missing. The message of the server can come later.
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (buildErrors.length === 0) fail(error);
  }
}

function describeGame(game: AnyGame, agents: string[]): GameInfo {
  const { id, version, players, optionsSchema } = game;
  return { id, version, players, optionsSchema: toJsonSchema(optionsSchema), agents };
}

function toJsonSchema(schema: z.ZodType): GameInfo['optionsSchema'] {
  try {
    // A function in the schema cannot be sent to another page, so only plain JSON stays.
    const json = JSON.stringify(z.toJSONSchema(schema, { io: 'input' }));
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}
