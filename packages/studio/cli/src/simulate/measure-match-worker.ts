/** The entry of a worker that plays a kept match again, and measures it. */
import { pathToFileURL } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { createMatchReport, type SavedMatch } from '@boardgame-studio/core-engine';
import {
  findMetrics,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
} from '@boardgame-studio/sdk';
import type { MatchNumbers } from '@boardgame-studio/studio-protocol';
import type { WorkerAnswer } from './run-worker.js';

export interface MeasureData {
  /** The built modules of the game, by their paths. */
  readonly rules: string;
  readonly metrics: string | null;
  readonly match: SavedMatch;
}

type AnyGame = GameDefinition<unknown, GameCommand, GameEvent, unknown, unknown, GameEvent>;

const load = async (file: string) =>
  (await import(pathToFileURL(file).href)) as Readonly<Record<string, unknown>>;

async function measure(): Promise<WorkerAnswer<MatchNumbers>> {
  const { rules, metrics: file, match } = workerData as MeasureData;
  try {
    const metrics = file === null ? [] : findMetrics(await load(file));
    const report = createMatchReport((await load(rules)).default as AnyGame, match, { metrics });
    if (report.failure) return { ok: false, problem: report.failure.message };
    return {
      ok: true,
      result: {
        turns: report.turns,
        moves: report.players.map(({ commands }) => commands),
        scores: report.scores,
        metrics: metrics.flatMap(({ id, name }) => {
          const measured = report.metrics[id];
          return measured ? [{ name, values: measured.values }] : [];
        }),
        problems: report.problems.map(({ message }) => message),
      },
    };
  } catch (error) {
    return { ok: false, problem: error instanceof Error ? error.message : String(error) };
  }
}

void measure().then((message) => {
  parentPort?.postMessage(message);
});
