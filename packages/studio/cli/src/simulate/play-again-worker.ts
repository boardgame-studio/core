/** The entry of a worker that plays one match of a simulation again. */
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import type { SavedMatch } from '@boardgame-studio/core-engine';
import { replayBatchMatch, type Experiment } from '@boardgame-studio/runtime-batch';
import {
  findBots,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
} from '@boardgame-studio/sdk';
import type { WorkerAnswer } from './run-worker.js';

export interface PlayAgainData {
  /** The built modules of the game, by their paths. */
  readonly rules: string;
  readonly bots: string | null;
  readonly experiment: Experiment;
  /** The number of the match, from 0. */
  readonly index: number;
}

export interface PlayedAgain {
  readonly match: SavedMatch;
  readonly winners: readonly string[] | null;
}

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

const load = async (file: string) =>
  (await import(pathToFileURL(file).href)) as Readonly<Record<string, unknown>>;

async function play(): Promise<WorkerAnswer<PlayedAgain>> {
  const { rules, bots, experiment, index } = workerData as PlayAgainData;
  try {
    const session = await replayBatchMatch(
      {
        game: (await load(rules)).default as AnyGame,
        bots: findBots(bots === null ? { default: [] } : await load(bots)),
      },
      experiment,
      index,
    );
    return {
      ok: true,
      result: { match: session.save(), winners: session.result?.winners ?? null },
    };
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) };
  }
}

void play().then((message) => {
  parentPort?.postMessage(message);
});
