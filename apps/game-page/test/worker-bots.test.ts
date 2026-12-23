import { createRandom, type AnyBot, type BotEntry, type GameCommand } from '@boardgame-studio/sdk';
import { describe, expect, it, vi } from 'vitest';
import type { BotRequest } from '../src/bot-messages.js';
import { serveBots, type WorkerScope } from '../src/bot-worker.js';
import { moveToWorkers, type BotWorker } from '../src/worker-bots.js';

/** The bots of a module from before `defineBots`. */
const list = (bots: Record<string, AnyBot>) =>
  new Map(Object.entries(bots).map(([id, bot]): [string, BotEntry] => [id, { id, name: id, bot }]));

/** Workers in memory, which serve the bots of `module`. */
function createWorkers(module: Record<string, unknown>) {
  const started: (BotWorker & { isStopped: boolean })[] = [];
  const requests: BotRequest[] = [];
  const createWorker = () => {
    const worker: BotWorker & { isStopped: boolean } = {
      isStopped: false,
      onmessage: null,
      onerror: null,
      postMessage: (message: BotRequest) => {
        requests.push(message);
        queueMicrotask(() => scope.onmessage?.({ data: message }));
      },
      terminate: () => {
        worker.isStopped = true;
      },
    };
    const scope: WorkerScope = {
      onmessage: null,
      postMessage: (message) => {
        if (!worker.isStopped) queueMicrotask(() => worker.onmessage?.({ data: message }));
      },
    };
    serveBots(module, scope);
    started.push(worker);
    return worker;
  };
  return { createWorker, started, requests };
}

const actions: GameCommand[] = [{ type: 'A' }, { type: 'B' }, { type: 'C' }];

function choiceFor(playerId: string, random = createRandom(playerId)) {
  return { playerId, view: { turn: 1 }, actions, random, timeLimit: 5000 };
}

describe('bots in workers', () => {
  it('asks the bot with the same ID in a worker, and keeps the worker for the next move', async () => {
    const picker: AnyBot = { chooseCommand: ({ actions, random }) => random.pick(actions) };
    const { createWorker, started, requests } = createWorkers({ picker });
    const bots = moveToWorkers(list({ picker }), createWorker);
    const random = createRandom('ana');
    const first = await bots.get('picker')?.bot.chooseCommand(choiceFor('ana', random));
    await bots.get('picker')?.bot.chooseCommand(choiceFor('ana', random));
    expect(actions).toContainEqual(first);
    expect(started).toHaveLength(1);
    expect(requests.map(({ bot, timeLimit }) => [bot, timeLimit])).toEqual([
      ['picker', 5000],
      ['picker', 5000],
    ]);
    // The random numbers of the player continue from one move to the next.
    expect(requests[1]?.random).not.toEqual(requests[0]?.random);
  });

  it('stops the worker of a player whose time is over, and starts another for the next move', async () => {
    const slow: AnyBot = { chooseCommand: () => new Promise<never>(() => undefined) };
    const quick: AnyBot = { chooseCommand: ({ actions }) => actions.at(0) ?? { type: 'NONE' } };
    const { createWorker, started } = createWorkers({ slow, quick });
    const bots = moveToWorkers(list({ slow, quick }), createWorker);
    void bots.get('slow')?.bot.chooseCommand(choiceFor('ana'));
    bots.get('slow')?.bot.cancel?.('ana');
    expect(started[0]?.isStopped).toBe(true);
    await expect(bots.get('quick')?.bot.chooseCommand(choiceFor('boris'))).resolves.toEqual({
      type: 'A',
    });
    expect(started).toHaveLength(2);
  });

  it('gives the error of a bot to the page, and keeps its time limit', async () => {
    const broken: AnyBot = {
      timeLimit: 9000,
      chooseCommand: () => {
        throw new Error('No idea.');
      },
    };
    const bots = moveToWorkers(list({ broken }), createWorkers({ broken }).createWorker);
    expect(bots.get('broken')?.bot.timeLimit).toBe(9000);
    await expect(bots.get('broken')?.bot.chooseCommand(choiceFor('ana'))).rejects.toThrow(
      'No idea.',
    );
  });

  it('fails the waiting moves when the worker cannot start', async () => {
    const bot: AnyBot = { chooseCommand: ({ actions }) => actions.at(0) ?? { type: 'NONE' } };
    const worker = {
      onmessage: null,
      onerror: null as BotWorker['onerror'],
      postMessage: () => {
        queueMicrotask(() => worker.onerror?.({ message: 'SyntaxError in bots.ts' }));
      },
      terminate: vi.fn(),
    };
    const bots = moveToWorkers(list({ bot }), () => worker);
    await expect(bots.get('bot')?.bot.chooseCommand(choiceFor('ana'))).rejects.toThrow(
      'SyntaxError in bots.ts',
    );
    expect(worker.terminate).toHaveBeenCalledOnce();
  });
});
