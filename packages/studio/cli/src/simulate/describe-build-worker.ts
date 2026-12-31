/** The entry of a worker that loads a build, and says who can play it. */
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { describeBots, findBots } from '@boardgame-studio/sdk';
import type { BuildPlayers } from '@boardgame-studio/studio-protocol';
import type { WorkerAnswer } from './run-worker.js';

export interface DescribeData {
  /** The built module of the bots, by its path. */
  readonly bots: string;
}

async function describe(): Promise<WorkerAnswer<BuildPlayers['bots']>> {
  try {
    const { bots } = workerData as DescribeData;
    const module = (await import(pathToFileURL(bots).href)) as Readonly<Record<string, unknown>>;
    return { ok: true, result: describeBots(findBots(module)) };
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) };
  }
}

void describe().then((message) => {
  parentPort?.postMessage(message);
});
