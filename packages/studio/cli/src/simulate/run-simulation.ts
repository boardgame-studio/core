import { availableParallelism } from 'node:os';
import { Worker } from 'node:worker_threads';
import { stoppedMatch, type Experiment, type MatchRecord } from '@boardgame-studio/runtime-batch';
import { Problem } from '@boardgame-studio/studio-project';
import {
  DONE,
  LOADING,
  SLOT,
  type GameFiles,
  type WorkerData,
  type WorkerMessage,
} from './worker-data.js';

export interface SimulationOptions {
  /** How many matches run at the same time. The default is one for each processor core. */
  readonly workers?: number;
  /** Stops a match after this time, in milliseconds. The default is 5 minutes. */
  readonly matchTimeout?: number;
  /** Stops the run when the game does not load in this time, in milliseconds. The default is 1 minute. */
  readonly loadTimeout?: number;
  /** Cancels the run. The matches that are over stay in the result. */
  readonly signal?: AbortSignal;
  /**
   * Called before the first match, and after each one with its record. `threads` says how many
   * matches are over in each worker thread. A thread that was replaced goes on in its place.
   */
  readonly onProgress?: (threads: readonly number[], record: MatchRecord | null) => void;
}

export interface SimulationRun {
  /** The matches that are over, by their number. */
  readonly records: readonly MatchRecord[];
  readonly cancelled: boolean;
}

const MATCH_TIMEOUT = 5 * 60_000;
const LOAD_TIMEOUT = 60_000;
/** The heap of one worker. A match that needs more is recorded as a failure. */
const MEMORY_MB = 512;

/** The built worker. The tests run the sources, so the worker comes from `dist` in both cases. */
const WORKER_URL = new URL(
  import.meta.url.endsWith('.ts') ? '../../dist/simulate/worker.js' : './worker.js',
  import.meta.url,
);

/**
 * Plays an experiment in worker threads. The number of workers does not change the records.
 *
 * A match that hangs, stalls, crashes its worker or needs too much memory is recorded with its seed, and a
 * new worker goes on. How long a match takes depends on the computer, so only the failure
 * `MATCH_TIMEOUT` can differ between two runs. Rejects with a `Problem` when no match can run.
 */
export async function runSimulation(
  files: GameFiles,
  experiment: Experiment,
  {
    workers = availableParallelism(),
    matchTimeout = MATCH_TIMEOUT,
    loadTimeout = LOAD_TIMEOUT,
    signal,
    onProgress,
  }: SimulationOptions = {},
): Promise<SimulationRun> {
  for (const [name, value] of Object.entries({ workers, matchTimeout, loadTimeout })) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new Problem(`Expected "${name}" from 1, but got ${String(value)}.`);
    }
  }
  const { matches } = experiment;
  if (!Number.isSafeInteger(matches) || matches < 1 || matches > 100_000) {
    throw new Problem(`Expected 1 to 100,000 matches, but got ${String(matches)}.`);
  }

  const records = new Map<number, MatchRecord>();
  const next = new Int32Array(new SharedArrayBuffer(4));
  // Stops the other workers when one finds that no match can run.
  const failed = new AbortController();
  const stop = AbortSignal.any([failed.signal, ...(signal ? [signal] : [])]);
  const threads = Array.from({ length: Math.min(workers, matches) }, () => 0);
  if (!stop.aborted) onProgress?.([...threads], null);

  const keepWorking = async (thread: number) => {
    const add = (record: MatchRecord) => {
      if (stop.aborted || records.has(record.index)) return;
      records.set(record.index, record);
      threads[thread] = (threads[thread] ?? 0) + 1;
      onProgress?.([...threads], record);
    };
    while (!stop.aborted && Atomics.load(next, 0) < matches) {
      const end = await runWorker(
        { files, experiment, next },
        { matchTimeout, loadTimeout },
        stop,
        add,
      );
      if (end === null) continue;
      const { index, commands, code, message } = end;
      if (index === LOADING) throw new Problem(message);
      add({
        ...stoppedMatch(experiment, index, { code, message }, commands),
        result: null,
      });
    }
  };
  await Promise.all(
    threads.map((_done, thread) =>
      keepWorking(thread).catch((error: unknown) => {
        failed.abort();
        throw error;
      }),
    ),
  );
  return {
    records: [...records.values()].sort((a, b) => a.index - b.index),
    cancelled: signal?.aborted === true && records.size < matches,
  };
}

/** Why a worker stopped before the matches ran out, and in which match. */
interface EarlyEnd {
  readonly index: number;
  readonly commands: number;
  readonly code: 'MATCH_TIMEOUT' | 'MATCH_STALLED' | 'MATCH_CRASHED' | 'OUT_OF_MEMORY';
  readonly message: string;
}

/** Runs one worker until no match is left, or until it has to stop. */
async function runWorker(
  data: Omit<WorkerData, 'slots'>,
  { matchTimeout, loadTimeout }: { matchTimeout: number; loadTimeout: number },
  signal: AbortSignal,
  add: (record: MatchRecord) => void,
): Promise<EarlyEnd | null> {
  const slots = new Int32Array(new SharedArrayBuffer(8));
  slots[SLOT.match] = LOADING;
  const workerData: WorkerData = { ...data, slots };
  const worker = new Worker(WORKER_URL, {
    workerData,
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
  });
  // What a game logs is dropped. A thousand matches would hide the progress.
  worker.stdout.resume();
  worker.stderr.resume();

  const ended = Promise.withResolvers<undefined>();
  let last = LOADING;
  // Only the handlers below set these two.
  let end = null as Pick<EarlyEnd, 'code' | 'message'> | null;
  let refused = null as string | null;
  worker.on('message', (message: WorkerMessage) => {
    if (message.type === 'refused') refused = message.message;
    else {
      last = message.record.index;
      add(message.record);
    }
  });
  worker.on('error', (error: Error & { code?: string }) => {
    end ??=
      error.code === 'ERR_WORKER_OUT_OF_MEMORY'
        ? { code: 'OUT_OF_MEMORY', message: `The match needed more than ${MEMORY_MB} MB.` }
        : { code: 'MATCH_CRASHED', message: error.message };
  });
  worker.on('exit', (code) => {
    if (code !== 0) end ??= { code: 'MATCH_CRASHED', message: 'The worker of the match stopped.' };
    ended.resolve(undefined);
  });

  // The worker cannot answer during an endless loop, so the host looks at what it is doing.
  let seen = LOADING;
  let since = performance.now();
  const watch = setInterval(
    () => {
      const index = Atomics.load(slots, SLOT.match);
      const limit = index === LOADING ? loadTimeout : matchTimeout;
      if (index !== seen) {
        seen = index;
        since = performance.now();
      } else if (performance.now() - since > limit) {
        const what = index === LOADING ? 'Loading the game' : 'The match';
        const message = `${what} took longer than ${limit / 1000} seconds.`;
        end ??= { code: 'MATCH_TIMEOUT', message };
        void worker.terminate();
      }
    },
    Math.min(100, matchTimeout, loadTimeout),
  );
  const cancel = () => void worker.terminate();
  signal.addEventListener('abort', cancel, { once: true });
  if (signal.aborted) cancel();
  await ended.promise;
  clearInterval(watch);
  signal.removeEventListener('abort', cancel);

  if (signal.aborted) return null;
  if (refused !== null) throw new Problem(refused);
  const index = Atomics.load(slots, SLOT.match);
  // The worker did all its work, or it stopped after a match was over.
  if (index === DONE || (index !== LOADING && index === last)) return null;
  // Node.js ends a worker when nothing in it can happen any more.
  end ??= {
    code: 'MATCH_STALLED',
    message:
      index === LOADING
        ? 'The game does not load: it waits for something that never comes.'
        : 'The match stopped: a bot waits for something that never comes.',
  };
  return { index, commands: Atomics.load(slots, SLOT.commands), ...end };
}
