import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { planMatch, type Experiment } from '@boardgame-studio/runtime-batch';
import type { SavedMatch } from '@boardgame-studio/core-engine';
import { getVersionFolder, isBundle, readBundle } from '@boardgame-studio/studio-project';
import { HttpError } from '../server/http.js';
import type { PlayAgainData, PlayAgainMessage } from './play-again-worker.js';
import type { ReportStore } from './reports.js';

/** How long the bots may think in the whole match, in milliseconds. */
const LONGEST = 5 * 60_000;
const MEMORY_MB = 512;

/** The built worker, also for the tests, which run the sources. */
const WORKER_URL = new URL(
  import.meta.url.endsWith('.ts')
    ? '../../dist/simulate/play-again-worker.js'
    : './play-again-worker.js',
  import.meta.url,
);

/**
 * Plays a match of a simulation again, and gives it as a file that the Studio opens. A match that
 * failed ends before the move that broke it. Throws an `HttpError`, such as when the build of the
 * simulation is gone: other rules would show another match.
 */
export async function playAgain(
  store: ReportStore,
  gameFolder: string,
  { version, name, index }: { version: string; name: string; index: number },
): Promise<object> {
  const report = await store.readOf(version, name);
  if (report === null) throw new HttpError(404, `There is no result "${name}".`);
  const { botNames, game, matches } = report;
  const experiment = report.experiment as Experiment;
  if (!Number.isSafeInteger(index) || index < 0 || index >= experiment.matches) {
    throw new HttpError(404, `The result has no match ${index + 1}.`);
  }
  const folder = isBundle(gameFolder)
    ? gameFolder
    : path.join(getVersionFolder(gameFolder, version), 'build');
  const refuse = (reason: string) =>
    new HttpError(
      409,
      `The build ${version} ${reason}, so its matches cannot be shown again. Start the simulation again to watch them.`,
    );
  if (!isBundle(folder)) throw refuse('is gone');
  const { manifest } = readBundle(folder);
  if (manifest.contentHash !== game.contentHash) {
    throw refuse('has other code now than when this simulation ran');
  }

  const failed = matches.find((match) => match.index === index && match.failure !== null);
  const pathOf = (file: string | null | undefined) => (file ? path.join(folder, file) : null);
  const saved = await run({
    rules: path.join(folder, manifest.rules),
    bots: pathOf(manifest.bots),
    experiment: failed ? { ...experiment, maxCommands: failed.commands } : experiment,
    index,
  });
  const { seats } = planMatch(experiment, index);
  const names = seats.map(({ entry, bot }) => botNames[entry] ?? bot);
  return {
    ...saved.match,
    seats: seats.map(({ bot, entry }, seat) => {
      const known = names[seat] ?? bot;
      const isShared = names.filter((other) => other === known).length > 1;
      return { name: isShared ? `${known} ${entry + 1}` : known, bot };
    }),
    winners: saved.winners,
  };
}

/** In a worker, so that each run loads the build as it is now, and a bot that hangs can be stopped. */
async function run(
  data: PlayAgainData,
): Promise<{ readonly match: SavedMatch; readonly winners: readonly string[] | null }> {
  const worker = new Worker(WORKER_URL, {
    workerData: data,
    env: {},
    execArgv: [],
    stdout: true,
    stderr: true,
    resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB },
  });
  worker.stdout.resume();
  worker.stderr.resume();
  const { promise, resolve, reject } = Promise.withResolvers<PlayAgainMessage>();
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
    if (!answer.ok) throw new HttpError(400, `The match cannot be played: ${answer.problem}`);
    return answer;
  } finally {
    clearTimeout(timer);
    void worker.terminate();
  }
}
