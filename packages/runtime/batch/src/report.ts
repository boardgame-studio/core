import { ENGINE_VERSION } from '@boardgame-studio/core-engine';
import { findNonJson, PlatformError, z, type MetricDescription } from '@boardgame-studio/sdk';
import type { Experiment } from './experiment.js';
import { FORMAT, FORMAT_VERSION, reportSchema, type SimulationReport } from './format.js';
import { describeMetrics } from './metrics.js';
import type { SimulatedMatch } from './play.js';
import { combineReports } from './summarize.js';

/** What a report needs besides the matches. */
export interface ReportInfo {
  readonly game: SimulationReport['game'];
  readonly experiment: Experiment;
  readonly botNames: readonly string[];
  /** What the game tracks. */
  readonly metrics?: readonly MetricDescription[] | undefined;
  readonly cancelled?: boolean;
  readonly createdAt: Date;
  readonly duration: number;
}

export function createReport(
  { game, experiment, botNames, metrics = [], cancelled = false, createdAt, duration }: ReportInfo,
  records: readonly SimulatedMatch[],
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
    matches: ordered.map(({ index, seed, commands, failure, report }) => ({
      index,
      seed,
      commands,
      turns: report?.ending === 'finished' ? report.turns : null,
      winners: report?.winners ?? null,
      scores: report?.scores ?? null,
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
