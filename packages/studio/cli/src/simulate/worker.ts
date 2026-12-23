/**
 * The entry of a simulation worker. It takes the next match of the experiment until none is left,
 * so a worker with short matches plays more of them.
 */
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { runBatch } from '@boardgame-studio/runtime-batch';
import {
  findBots,
  findMetrics,
  PlatformError,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
} from '@boardgame-studio/sdk';
import { DONE, SLOT, type WorkerData, type WorkerMessage } from './worker-data.js';

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

const port = parentPort;
if (port === null) throw new Error('This module runs only as a worker.');
const { files, experiment, next, slots } = workerData as WorkerData;
const send = (message: WorkerMessage) => {
  port.postMessage(message);
};
const load = async (file: string) =>
  (await import(pathToFileURL(file).href)) as Readonly<Record<string, unknown>>;

// Not at the top level: a worker that waits for nothing then just ends, and the host sees that the
// match stalled.
async function work(): Promise<void> {
  try {
    const { default: game } = await load(files.rules);
    const bots = findBots(files.bots === null ? { default: [] } : await load(files.bots));
    const metrics = files.metrics === null ? [] : findMetrics(await load(files.metrics));
    const onTurn = (_index: number, commands: number) => {
      Atomics.store(slots, SLOT.commands, commands);
    };
    for (;;) {
      const index = Atomics.add(next, 0, 1);
      if (index >= experiment.matches) break;
      Atomics.store(slots, SLOT.commands, 0);
      Atomics.store(slots, SLOT.match, index);
      const options = { from: index, count: 1, onTurn };
      for await (const record of runBatch(
        { game: game as AnyGame, bots, metrics },
        experiment,
        options,
      )) {
        send({ type: 'record', record });
      }
    }
    Atomics.store(slots, SLOT.match, DONE);
  } catch (error) {
    const known = error instanceof PlatformError;
    const message = error instanceof Error ? error.message : String(error);
    send({ type: 'refused', message: known ? message : `The game does not load: ${message}` });
  }
}

void work();
