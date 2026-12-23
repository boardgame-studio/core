import { findMetrics, METRIC_LIMITS, PlatformError, z } from '@boardgame-studio/sdk';
import {
  createMatchReport,
  parseMatchReport,
  type MatchReport,
} from '@boardgame-studio/core-engine';
import { checkSize, fail, type ExpectedGame } from './check.js';
import { failureOf, gameOf, type BundleModules } from './execute.js';
import type { ExecutionLimits } from './limits.js';
import { botSeats, SANDBOX_CONTRACT_VERSION, savedMatch, type StepFailure } from './messages.js';

export const reportRequestSchema = z.strictObject({
  contractVersion: z.literal(SANDBOX_CONTRACT_VERSION),
  kind: z.literal('report'),
  savedMatch,
  bots: botSeats,
  /** Why a match without a result is over. The default is `stopped`. */
  ending: z.enum(['abandoned', 'stopped']).optional(),
  /** Why the match broke. */
  failure: z.strictObject({ code: z.string(), message: z.string() }).nullable().optional(),
  /** When each revision was made, in milliseconds, from revision 0. */
  times: z.array(z.number().nullable()).optional(),
});

/** Asks for the report of a match. Unlike a step, it changes nothing. */
export type ReportRequest = z.infer<typeof reportRequestSchema>;

/** What a provider returns for a report. */
export type ReportOutcome =
  | { readonly ok: true; readonly report: MatchReport }
  | { readonly ok: false; readonly failure: StepFailure };

/**
 * Makes the report of a match inside the sandbox, by playing the match again. It runs game code, so
 * it belongs inside the sandbox only. When the metrics of the game cannot be loaded, the report has
 * everything else and names the problem.
 */
export async function reportMatch(modules: BundleModules, input: unknown): Promise<ReportOutcome> {
  try {
    const parsed = reportRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw new PlatformError('INVALID_ARGUMENT', 'The report request does not fit the contract.');
    }
    const { savedMatch: saved, bots, ending, failure, times } = parsed.data;
    let metrics: ReturnType<typeof findMetrics> = [];
    let problem: string | null = null;
    try {
      metrics = await metricsOf(modules);
    } catch (error) {
      problem = failureOf(error).message;
    }
    const report = createMatchReport(gameOf(modules), saved, {
      metrics,
      bots,
      ...(ending === undefined ? {} : { ending }),
      ...(failure === undefined ? {} : { failure }),
      ...(times === undefined ? {} : { times }),
    });
    if (problem !== null) report.problems.push({ metric: 'metrics.js', message: problem });
    return { ok: true, report };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

/** The metrics of a bundle, or none. */
export async function metricsOf({
  metrics,
}: BundleModules): Promise<ReturnType<typeof findMetrics>> {
  return metrics === undefined ? [] : findMetrics(await metrics());
}

/**
 * What the trusted side checks before it keeps a report: its shape, its limits, and that it is of
 * the same game, players and length as the match. It runs no game code. The numbers themselves are
 * the word of the game: a designer who changes them only fools themselves.
 */
export function checkReport(
  request: ReportRequest,
  raw: unknown,
  limits: ExecutionLimits,
  game: ExpectedGame,
): ReportOutcome {
  const tooLarge = checkSize(raw, limits);
  if (tooLarge !== null) return tooLarge;
  const { players, revision } = request.savedMatch;
  const bots = players.map((player) => request.bots[player] ?? null);
  return checkMatchReport(raw, { bots, maxCommands: revision }, game);
}

/** The same without a saved match, for a host that knows only who played. It checks no size. */
export function checkMatchReport(
  raw: unknown,
  /** The bot of each seat, or `null` for a person, and the most commands that there can be. */
  {
    bots,
    maxCommands,
  }: { readonly bots: readonly (string | null)[]; readonly maxCommands: number },
  game: ExpectedGame,
): ReportOutcome {
  let report: MatchReport;
  try {
    report = parseMatchReport(raw);
  } catch (error) {
    return fail(
      'INVALID_RESULT',
      `The report does not fit its format: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const { id, version } = report.game;
  if (id !== game.id || version !== game.version) {
    return fail(
      'INVALID_RESULT',
      `The report is of "${id}" version ${String(version)}, not of "${game.id}" version ${String(game.version)}.`,
    );
  }
  const count = bots.length;
  const isSeat = (seat: number) => seat < count;
  const fits =
    report.players.length === count &&
    report.players.every(({ bot }, seat) => bot === bots[seat]) &&
    report.commands <= maxCommands &&
    (report.winners ?? []).every(isSeat) &&
    (report.scores === null || report.scores.length === count) &&
    report.actions.every(({ seat }) => isSeat(seat)) &&
    Object.keys(report.metrics).length <= METRIC_LIMITS.count;
  return fits
    ? { ok: true, report }
    : fail('INVALID_RESULT', 'The report does not follow from the match.');
}
