import { PlatformError, z } from '@boardgame-studio/game-sdk';
import type { GameInfo, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getAgents } from './agents.js';
import { getAdapter, getGame, type AnyGame, type GameModules } from './game-modules.js';
import { listAdapter } from './list-adapter.js';
import { openMatchTable, type MatchTable } from './match-table.js';
import { StudioLink } from './studio-link.js';

/** Loads the game, and then does what the Studio says. */
export function startGamePage(
  modules: GameModules,
  { stage, studioOrigin }: { readonly stage: HTMLElement; readonly studioOrigin: string },
): void {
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
  try {
    const game = getGame(modules);
    const agents = getAgents(game, modules);
    const options = {
      stage,
      label: modules.manifest.name,
      game,
      adapter: getAdapter(modules) ?? listAdapter,
      agents,
      assets: modules.assets,
      onError: fail,
    };
    let table: MatchTable | null = null;
    const leave = async () => {
      const old = table;
      table = null;
      await old?.close();
    };
    const start = async (settings: MatchSettings, commit: string | null) => {
      await leave();
      try {
        table = await openMatchTable(
          {
            ...options,
            onChange: (match) => {
              link.send({ type: 'match', match });
            },
          },
          settings,
          commit,
        );
      } catch (error) {
        // Wrong settings are not a bug of the game.
        if (!(error instanceof PlatformError) || error.code === 'GAME_CODE_FAILED') throw error;
        link.send({ type: 'refused', message: error.message });
        link.send({ type: 'match', match: null });
      }
    };

    /** Opening and closing take time, so each message waits for the one before. */
    let work = Promise.resolve();
    link.onMessage((message) => {
      work = work
        .then(async () => {
          if (message.type === 'start') {
            await start(message.settings, message.commit);
            return;
          }
          await leave();
          link.send({ type: 'match', match: null });
        })
        .catch(fail);
    });
    link.send({ type: 'ready', game: describeGame(game, [...agents.keys()]) });
  } catch (error) {
    fail(error);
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
