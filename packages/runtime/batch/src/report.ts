import { ENGINE_VERSION } from '@boardgame-studio/core-engine';
import { findNonJson, PlatformError, z, type GameMetric } from '@boardgame-studio/sdk';
import type { Experiment } from './experiment.js';
import { FORMAT, FORMAT_VERSION, reportSchema, type SimulationReport } from './format.js';
import { describeMetrics } from './metrics.js';
import type { MatchRecord } from './run-batch.js';
import { combineReports } from './summarize.js';

/** What a report needs besides the matches. */
export interface ReportInfo {
  readonly game: SimulationReport['game'];
  readonly experiment: Experiment;
  readonly botNames: readonly string[];
  /** The metrics of the game definition. */
  readonly metrics?: readonly GameMetric<never, never>[] | undefined;
  readonly cancelled?: boolean;
  readonly createdAt: Date;
  readonly duration: number;
}

export function createReport(
  { game, experiment, botNames, metrics = [], cancelled = false, createdAt, duration }: ReportInfo,
  records: readonly MatchRecord[],
): SimulationReport {
  const infos = describeMetrics(metrics);
  const ordered = [...records].sort((a, b) => a.index - b.index);
  return {
    format: FORMAT,
    formatVersion: FORMAT_VERSION,
    engineVersion: ENGINE_VERSION,
    createdAt: createdAt.toISOString(),
    duration,
    game,
    experiment: { ...experiment, bots: [...experiment.bots] },
    botNames: [...botNames],
    cancelled,
    metrics: infos,
    // Adding in another order could change the last digit of a sum.
    summary: combineReports(
      ordered.map(({ report, failure, seats }) => ({
        report,
        failure,
        entries: seats.map(({ entry }) => entry),
      })),
      { seats: experiment.bots.length, groups: experiment.bots.length, metrics: infos },
    ),
    matches: ordered.map(({ index, seed, seats, commands, result, failure, report }) => ({
      index,
      seed,
      commands,
      turns: report?.ending === 'finished' ? report.turns : null,
      winners:
        result && seats.flatMap((s, seat) => (result.winners.includes(s.playerId) ? [seat] : [])),
      scores: result?.scores
        ? seats.map(({ playerId }) => result.scores?.[playerId] ?? null)
        : null,
      failure,
      metrics: Object.fromEntries(
        Object.entries(report?.metrics ?? {}).map(([id, { values }]) => [id, values]),
      ),
    })),
  };
}

/** Checks a report from a file or a database. Throws a `PlatformError` that explains the problem. */
export function parseReport(data: unknown): SimulationReport {
  const header = z.object({ format: z.literal(FORMAT), formatVersion: z.int() }).safeParse(data);
  if (!header.success) throw invalid('This is not a simulation report.');
  if (header.data.formatVersion !== FORMAT_VERSION) {
    throw new PlatformError(
      'INCOMPATIBLE_FORMAT',
      `This report uses version ${header.data.formatVersion} of the file format, but this version of Boardgame Studio reads version ${FORMAT_VERSION}.`,
    );
  }
  const problem = findNonJson(data);
  if (problem !== null) throw invalid(`The value at "${problem}" is not plain JSON data.`);
  const parsed = reportSchema.safeParse(data);
  if (!parsed.success) throw invalid(z.prettifyError(parsed.error));
  return parsed.data;
}

function invalid(problem: string): PlatformError {
  return new PlatformError('INVALID_REPORT', `The report is not valid. ${problem}`);
}
