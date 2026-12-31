import { Worker } from 'node:worker_threads';
import { HttpError } from '../server/http.js';

/** How long the code of the game may take, in milliseconds. */
const LONGEST = 5 * 60_000;
const MEMORY_MB = 512;

/** What a worker sends at its end. */
export type WorkerAnswer<Result> =
  { readonly ok: true; readonly result: Result } | { readonly ok: false; readonly problem: string };

/**
 * Runs code of a game once, in a worker, so that each run loads the build as it is now, and code that
 * hangs can be stopped. `name` is the one of a built module in this folder. Throws an `HttpError`.
 */
export async function runWorker<Result>(
  name: string,
  data: object,
  /** What did not work, before the reason. */
  failure = 'The match cannot be played',
): Promise<Result> {
  // The tests run the sources, and a worker needs the built one.
  const folder = import.meta.url.endsWith('.ts') ? '../../dist/simulate' : '.';
  const worker = new Worker(new URL(`${folder}/${name}.js`, import.meta.url), {
    workerData: data,
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
  });
  worker.stdout.resume();
  worker.stderr.resume();
  const { promise, resolve, reject } = Promise.withResolvers<WorkerAnswer<Result>>();
  const timer = setTimeout(() => {
    reject(new HttpError(504, `The match took longer than ${LONGEST / 60_000} minutes.`));
  }, LONGEST);
  worker.on('message', resolve);
  worker.on('error', reject);
  worker.on('exit', () => {
    reject(new HttpError(500, 'The match stopped before its end.'));
  });
  try {
    const answer = await promise;
    if (!answer.ok) throw new HttpError(400, `${failure}: ${answer.problem}`);
    return answer.result;
  } finally {
    clearTimeout(timer);
    void worker.terminate();
  }
}
