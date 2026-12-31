import path from 'node:path';
import {
  createReport,
  format,
  percent,
  plural,
  readable,
  viewOfSimulation,
  type Experiment,
  type SimulationReport,
} from '@boardgame-studio/runtime-batch';
import { RANDOM_BOT } from '@boardgame-studio/sdk';
import { getCodeVersion, isBundle, Problem } from '@boardgame-studio/studio-project';
import { NO_VERSION, type SimulationProgress } from '@boardgame-studio/studio-protocol';
import { buildGame } from '../build/build-game.js';
import { loadBundle } from '../build/load-bundle.js';
import { readAnalyticsFor } from '../build/read-analytics.js';
import { findBuild } from '../upload/upload-build.js';
import { renderReportPage } from './report-page.js';
import { ReportStore } from './reports.js';
import { runSimulation } from './run-simulation.js';

export interface SimulateOptions {
  /** The version of a build that is there, instead of a new one of the present files. */
  readonly build?: string | undefined;
  readonly matches?: number | undefined;
  /** The bots by ID, one for each seat. A single one plays every seat. */
  readonly bots?: readonly string[] | undefined;
  /** The number of players, when one bot plays every seat. The default is the fewest. */
  readonly players?: number | undefined;
  readonly seed?: string | undefined;
  /** The options of the game. */
  readonly options?: unknown;
  /** Moves the bots one seat on after each match. The default is yes. */
  readonly rotate?: boolean | undefined;
  readonly workers?: number | undefined;
  /** Stops a match after this time, in seconds. */
  readonly timeout?: number | undefined;
  /** Also writes the report as an HTML page. */
  readonly page?: boolean | undefined;
  /** The name of the report. The default is the time. */
  readonly name?: string | undefined;
  /** Runs the experiment of this report again. */
  readonly again?: string | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly log?: (line: string) => void;
  /** Called before the first match, and then while the matches run. */
  readonly progress?: (progress: SimulationProgress) => void;
}

export interface SimulateResult {
  readonly report: SimulationReport;
  readonly name: string;
  /** The report as JSON, and as a page when the options ask for it. */
  readonly files: { readonly data: string; readonly page: string | null };
}

const DEFAULT_MATCHES = 1000;
/**
 * Builds a game, or takes a build that is there, plays many matches of its bots, and keeps the report with the version of the game,
 * such as in `.bgs/0.3.0/simulations`. Throws a `Problem` when no match can run.
 */
export async function simulateGame(
  givenFolder: string,
  options: SimulateOptions = {},
): Promise<SimulateResult> {
  const { log = () => undefined, progress = () => undefined, signal, again, build } = options;
  const folder = path.resolve(givenFolder);
  const store = new ReportStore(folder);
  const name = options.name ?? (await store.nameOf(new Date()));
  // Checked first: a name that is not possible must not cost a long run.
  await store.read(name).catch((error: unknown) => {
    // An older file with this name that nobody can read is replaced.
    if (!store.isName(name)) throw error;
  });
  const earlier = again === undefined ? null : await store.read(again);
  if (again !== undefined && earlier === null) {
    const names = (await store.list()).slice(0, 5).map((report) => `"${report.name}"`);
    throw new Problem(
      `There is no report "${again}".${names.length > 0 ? ` The latest are: ${names.join(', ')}.` : ''}`,
    );
  }

  const chooseBundle = async (): Promise<string> => {
    if (isBundle(folder)) {
      if (build === undefined) return folder;
      throw new Problem('This is a build already, so it goes without --build.');
    }
    // The files of the game can be other ones now, and stay as they are.
    if (build !== undefined) return findBuild(folder, build).folder;
    return (await buildGame(folder, { log })).folder;
  };
  const bundleFolder = await chooseBundle();
  const { bundle, game, bots, metrics } = await loadBundle(bundleFolder);
  const { manifest } = bundle;
  if (earlier && earlier.game.id !== manifest.id) {
    throw new Problem(`The report "${again ?? ''}" is of another game: ${earlier.game.id}.`);
  }
  const experiment: Experiment = earlier
    ? (earlier.experiment as Experiment)
    : {
        seed: options.seed ?? randomSeed(),
        matches: options.matches ?? DEFAULT_MATCHES,
        bots: chooseBots(options, {
          known: [...bots.keys(), ...(game.getAvailableActions ? [RANDOM_BOT.id] : [])],
          players: game.players,
          name: manifest.name,
        }),
        ...(options.options === undefined ? {} : { options: options.options }),
        ...((options.rotate ?? true) ? { rotateSeats: true } : {}),
      };
  const botNames = experiment.bots.map((id) => bots.get(id)?.name ?? id);
  log(
    `Playing ${plural(experiment.matches, 'match', 'matches')} of ${manifest.name}${build === undefined ? '' : ` ${build}`}: ${botNames.join(', ')}. Seed: ${experiment.seed}`,
  );

  const createdAt = new Date();
  const start = performance.now();
  let failed = 0;
  let shown = -Infinity;
  const run = await runSimulation(
    {
      rules: path.join(bundleFolder, manifest.rules),
      bots: manifest.bots === null ? null : path.join(bundleFolder, manifest.bots),
      metrics: manifest.metrics === undefined ? null : path.join(bundleFolder, manifest.metrics),
    },
    experiment,
    {
      ...(options.workers === undefined ? {} : { workers: options.workers }),
      ...(options.timeout === undefined ? {} : { matchTimeout: options.timeout * 1000 }),
      ...(signal === undefined ? {} : { signal }),
      onProgress: (threads, record) => {
        if (record?.failure) failed += 1;
        const { matches } = experiment;
        const done = threads.reduce((sum, count) => sum + count, 0);
        const now = performance.now();
        if (now - shown < 100 && done < matches) return;
        shown = now;
        const left = done === 0 ? null : ((now - start) / done) * (matches - done);
        progress({ done, matches, failed, left, threads });
      },
    },
  );
  // Nobody knows which code an earlier build was made from.
  const version = build === undefined ? await getCodeVersion(folder) : null;
  const report = createReport(
    {
      game: {
        id: manifest.id,
        name: manifest.name,
        version: manifest.rulesVersion,
        contentHash: manifest.contentHash,
        commit: version?.commit ?? null,
        hasChanges: version?.hasChanges ?? null,
      },
      experiment,
      botNames,
      metrics,
      cancelled: run.cancelled,
      createdAt,
      duration: performance.now() - start,
    },
    run.records,
  );
  const { version: played = NO_VERSION } = manifest;
  await store.write(played, name, report);
  // A page from before must not stay beside a new report with the same name.
  if (!options.page) await store.deletePage(played, name);
  const page = options.page
    ? await store.writePage(
        played,
        name,
        renderReportPage(report, await readAnalyticsFor(folder, metrics, log)),
      )
    : null;
  if (earlier) log(compare(earlier, report));
  return { report, name, files: { data: store.fileOf(played, name), page } };
}

function chooseBots(
  { bots, players }: SimulateOptions,
  game: {
    readonly known: readonly string[];
    readonly players: { readonly min: number; readonly max: number };
    readonly name: string;
  },
): string[] {
  const { min, max } = game.players;
  const chosen = bots ?? game.known.slice(0, 1);
  const [first] = chosen;
  if (first === undefined) {
    throw new Problem(
      `${game.name} has no bots and does not list its actions, so nobody can play it. Add bots to the game, or "getAvailableActions" to its rules.`,
    );
  }
  const unknown = chosen.find((id) => !game.known.includes(id));
  if (unknown !== undefined) {
    throw new Problem(
      `${game.name} has no bot "${unknown}". Choose from: ${game.known.join(', ')}.`,
    );
  }
  if (chosen.length > 1 && players !== undefined && players !== chosen.length) {
    throw new Problem(
      `You gave ${String(chosen.length)} bots for ${String(players)} players. Give one bot for each player, or one for all.`,
    );
  }
  const count = chosen.length > 1 ? chosen.length : (players ?? min);
  if (count < min || count > max) {
    const range = min === max ? String(min) : `${String(min)} to ${String(max)}`;
    throw new Problem(`${game.name} needs ${range} players, but this is ${String(count)}.`);
  }
  return chosen.length > 1 ? [...chosen] : Array.from({ length: count }, () => first);
}

const randomSeed = () => Math.random().toString(36).slice(2, 10);

/** Such as `40 of 1,000 matches, 4.0%, about 20 seconds left`. */
export function describeProgress({ done, matches, failed, left }: SimulationProgress): string {
  return [
    `${format(done)} of ${format(matches)} matches`,
    percent(done / matches),
    ...(failed > 0 ? [`${format(failed)} failed`] : []),
    ...(left !== null && left > 2000 ? [`about ${duration(left)} left`] : []),
  ].join(', ');
}

function duration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return seconds < 90 ? plural(seconds, 'second') : plural(Math.round(seconds / 60), 'minute');
}

/** Says whether an experiment gave the same again. */
function compare(before: SimulationReport, now: SimulationReport): string {
  if (now.cancelled || before.cancelled) return 'One of the two runs was stopped early.';
  const same = JSON.stringify(before.matches) === JSON.stringify(now.matches);
  const build = before.game.contentHash === now.game.contentHash;
  if (same) return `Every match went as before${build ? '' : ', although the game has changed'}.`;
  return build
    ? 'Some matches went another way, although the game is the same. A bot may use a clock or Math.random, or a match ran out of time.'
    : 'Some matches went another way, because the game has changed.';
}

/** The report in a few lines, for a terminal. */
export function describeReport(report: SimulationReport): string {
  const { summary, duration: time } = report;
  const { seats, bots, mixed } = viewOfSimulation(report);
  const { won, withoutWinner, unfinished, failed } = summary.endings;
  const finished = won + withoutWinner;
  const wins = (names: readonly string[], rows: typeof summary.seats) => {
    const width = Math.max(...names.map((name) => name.length));
    return rows.map(
      ({ rate, low, high }, index) =>
        `  ${(names[index] ?? '').padEnd(width)}  ${percent(rate).padStart(5)}  (${percent(low)} to ${percent(high)})`,
    );
  };
  const turns = summary.distributions.find(({ metric }) => metric === 'turns')?.all;
  return [
    `${plural(summary.matches, 'match', 'matches')} in ${duration(time)}${report.cancelled ? `, stopped early: ${format(report.experiment.matches)} were planned` : ''}`,
    ...(finished > 0
      ? [
          'Wins by seat, with the range of the real rate:',
          ...wins(seats, summary.seats),
          ...(mixed ? ['Wins by bot:', ...wins(bots, summary.bots)] : []),
        ]
      : []),
    ...(turns
      ? [
          `Turns: ${format(turns.median)} in the middle, 90% of matches from ${format(turns.p5)} to ${format(turns.p95)}`,
        ]
      : []),
    ...(withoutWinner > 0 ? [`Without a winner: ${format(withoutWinner)}`] : []),
    ...(unfinished > 0 ? [`Not finished: ${format(unfinished)}`] : []),
    ...(failed > 0
      ? [
          `Failed: ${format(failed)}`,
          ...Object.entries(summary.failures).map(([code, count]) => {
            const example = report.matches.find(({ failure }) => failure?.code === code);
            return `  ${readable(code)}, ${plural(count, 'match', 'matches')}. The first is number ${String(example?.index ?? 0)}: ${(example?.failure?.message ?? '').split('\n')[0]?.slice(0, 200) ?? ''}`;
          }),
        ]
      : []),
    ...summary.problems.map(
      ({ message, matches }) => `${message} (in ${plural(matches, 'match', 'matches')})`,
    ),
  ].join('\n');
}
