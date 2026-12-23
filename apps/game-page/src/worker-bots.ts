import {
  createRandom,
  type BotEntry,
  type PlayerChoice,
  type Random,
  type RandomState,
  type SeededRandom,
} from '@boardgame-studio/sdk';
import type { CancellableBot as LoopBot } from '@boardgame-studio/runtime-local';
import type { BotRequest, BotResponse } from './bot-messages.js';

/** The part of a `Worker` that the page uses. */
export interface BotWorker {
  onmessage: ((event: { readonly data: BotResponse }) => void) | null;
  onerror: ((event: { readonly message?: string }) => void) | null;
  postMessage(message: BotRequest): void;
  terminate(): void;
}

type CancellableBot = LoopBot<unknown, BotRequest['actions'][number]>;
type Choice = PlayerChoice<unknown, BotRequest['actions'][number]>;

interface Pending {
  readonly worker: BotWorker;
  readonly resolve: (response: BotResponse) => void;
  readonly reject: (error: Error) => void;
}

/**
 * Lets the bots of a game think in workers, so that the page stays responsive, and so that a
 * bot over its time limit can be stopped. Each bot here stands for the one with the same ID in the
 * workers; their `timeLimit` comes from the bots of the page.
 */
export function moveToWorkers(
  bots: ReadonlyMap<string, BotEntry>,
  createWorker: () => BotWorker,
): Map<string, BotEntry & { readonly bot: CancellableBot }> {
  const idle: BotWorker[] = [];
  const pending = new Map<number, Pending>();
  /** The request that each player waits for. */
  const thinking = new Map<string, number>();
  /** The loop keeps one `Random` for each player in a match; the workers continue its numbers. */
  const states = new WeakMap<Random, RandomState>();
  let nextId = 1;

  const take = (): BotWorker => {
    const worker = idle.pop() ?? createWorker();
    worker.onmessage = ({ data }) => {
      const request = pending.get(data.id);
      if (!request) return;
      pending.delete(data.id);
      idle.push(worker);
      request.resolve(data);
    };
    worker.onerror = (event) => {
      worker.terminate();
      for (const [id, request] of pending) {
        if (request.worker !== worker) continue;
        pending.delete(id);
        request.reject(new Error(event.message ?? 'The worker of the bots could not start.'));
      }
    };
    return worker;
  };

  const startOf = (random: Random): RandomState =>
    states.get(random) ??
    ('getState' in random
      ? (random as SeededRandom).getState()
      : createRandom(String(Math.random())).getState());

  const ask = (botId: string, choice: Choice): Promise<Choice['actions'][number]> => {
    const id = nextId++;
    const worker = take();
    thinking.set(choice.playerId, id);
    const answer = new Promise<BotResponse>((resolve, reject) => {
      pending.set(id, { worker, resolve, reject });
    });
    worker.postMessage({
      id,
      bot: botId,
      playerId: choice.playerId,
      view: choice.view,
      actions: choice.actions,
      random: startOf(choice.random),
      timeLimit: choice.timeLimit ?? 0,
    });
    return answer.then((response) => {
      if (thinking.get(choice.playerId) === id) thinking.delete(choice.playerId);
      if ('error' in response) {
        const error = new Error(response.error.message);
        if (response.error.stack !== undefined) error.stack = response.error.stack;
        throw error;
      }
      states.set(choice.random, response.random);
      return response.command;
    });
  };

  /** Stops the worker of a player, so that a search over its time ends. */
  const cancel = (playerId: string): void => {
    const id = thinking.get(playerId);
    if (id === undefined) return;
    thinking.delete(playerId);
    const request = pending.get(id);
    if (!request) return;
    pending.delete(id);
    request.worker.terminate();
  };

  return new Map(
    [...bots].map(([botId, entry]) => [
      botId,
      {
        ...entry,
        bot: {
          ...(entry.bot.timeLimit !== undefined && { timeLimit: entry.bot.timeLimit }),
          chooseCommand: (choice: Choice) => ask(botId, choice),
          cancel,
        },
      },
    ]),
  );
}

/** Starts a module worker in the browser, which runs the module at the address. */
export function startWorker(url: string): BotWorker {
  const worker = new Worker(url, { type: 'module', name: 'bots' });
  const botWorker: BotWorker = {
    onmessage: null,
    onerror: null,
    postMessage: (message) => {
      worker.postMessage(message);
    },
    terminate: () => {
      worker.terminate();
    },
  };
  worker.onmessage = (event: MessageEvent<BotResponse>) => {
    botWorker.onmessage?.(event);
  };
  worker.onerror = (event) => {
    botWorker.onerror?.(event);
  };
  return botWorker;
}
