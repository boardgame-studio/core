import { findBots, restoreRandom } from '@boardgame-studio/sdk';
import type { BotRequest, BotResponse } from './bot-messages.js';

/** The part of a worker's global scope that serves the bots. */
export interface WorkerScope {
  onmessage: ((event: { readonly data: BotRequest }) => void) | null;
  postMessage(message: BotResponse): void;
}

/**
 * Answers the requests of the page with the bots of the game. It runs in a worker, so the page
 * can stop a bot that thinks too long.
 */
export function serveBots(module: Readonly<Record<string, unknown>>, scope: WorkerScope): void {
  const bots = findBots(module);
  scope.onmessage = ({ data }) => {
    const { id, bot: botId, playerId, view, actions, timeLimit } = data;
    const random = restoreRandom(data.random);
    void (async () => {
      const entry = bots.get(botId);
      if (!entry) throw new Error(`The game has no bot with the ID "${botId}".`);
      return entry.bot.chooseCommand({ playerId, view, actions, random, timeLimit });
    })().then(
      (command) => {
        scope.postMessage({ id, command, random: random.getState() });
      },
      (error: unknown) => {
        const { message, stack } =
          error instanceof Error ? error : { message: String(error), stack: undefined };
        scope.postMessage({ id, error: { message, ...(stack !== undefined && { stack }) } });
      },
    );
  };
}
