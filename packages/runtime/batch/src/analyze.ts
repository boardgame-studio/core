import {
  analyzeSteps,
  matchAnalysisSchema,
  replayMatch,
  withoutUndone,
  type SavedMatch,
  runAnalysis,
  type MatchAnalysis,
} from '@boardgame-studio/core-engine';
import {
  checkSize,
  failureOf,
  gameOf,
  metricsOf,
  type BundleModules,
  type ExecutionLimits,
  type StepFailure,
} from '@boardgame-studio/runtime-sandbox';
import { METRIC_LIMITS, PlatformError, z, type GameMetric } from '@boardgame-studio/sdk';
import { invalid } from './play.js';
import { matchPlayers, recordedMatchSchema, saveOf } from './record.js';

/** The version of this contract. A sandbox refuses a request of another version. */
export const ANALYZE_CONTRACT_VERSION = 1;

const analyzeRequestSchema = z.strictObject({
  contractVersion: z.literal(ANALYZE_CONTRACT_VERSION),
  kind: z.literal('analyze'),
  match: recordedMatchSchema,
});

/** Asks a sandbox for the numbers of a match at each revision, for the tools beside its replay. */
export type AnalyzeRequest = z.infer<typeof analyzeRequestSchema>;

export type AnalyzeOutcome =
  | { readonly ok: true; readonly analysis: MatchAnalysis }
  | { readonly ok: false; readonly failure: StepFailure };

/**
 * Plays a match again and measures it at each revision. It runs game code, so it belongs inside the
 * sandbox only. When the metrics cannot be loaded, the numbers of every game are still there.
 */
export async function analyzeInSandbox(
  modules: BundleModules,
  input: unknown,
): Promise<AnalyzeOutcome> {
  try {
    const parsed = analyzeRequestSchema.safeParse(input);
    if (!parsed.success) {
      const message = 'The request to analyze a match does not fit the contract.';
      throw new PlatformError('INVALID_ARGUMENT', message);
    }
    const game = gameOf(modules);
    const { saved: played } = await saveOf(modules, parsed.data.match);
    // The same revisions as in the recording of a whole match.
    const saved = withoutUndone(played as SavedMatch);
    let metrics: readonly GameMetric[] = [];
    let problem: string | null = null;
    try {
      metrics = await metricsOf(modules);
    } catch (error) {
      problem = failureOf(error).message;
    }
    const { steps } = replayMatch(game, saved);
    const { players } = saved;
    const analysis = runAnalysis(analyzeSteps(game, players, steps, metrics));
    return { ok: true, analysis: { ...analysis, problem } };
  } catch (error) {
    return { ok: false, failure: failureOf(error) };
  }
}

/**
 * What the trusted side checks before it shows an analysis: its size and shape, and that each row has
 * the players and the revisions of the match. It runs no game code. The numbers are the word of the game.
 */
export function checkAnalysis(
  { match }: AnalyzeRequest,
  raw: unknown,
  limits: ExecutionLimits,
): AnalyzeOutcome {
  const tooLarge = checkSize(raw, limits);
  if (tooLarge !== null) return tooLarge;
  const parsed = matchAnalysisSchema.safeParse(raw);
  if (!parsed.success) {
    return invalid(`The analysis does not fit the contract: ${z.prettifyError(parsed.error)}`);
  }
  const analysis = parsed.data;
  const count = matchPlayers(match).length;
  const revisions = analysis.rows[0]?.values.length ?? 0;
  const longest = 'savedMatch' in match ? match.savedMatch.revision + 1 : Infinity;
  const fits =
    revisions > 0 &&
    revisions <= longest &&
    analysis.rows.filter(({ id }) => id.startsWith('game.')).length <= METRIC_LIMITS.count &&
    analysis.rows.every(({ values, perPlayer, problem }) =>
      problem === null
        ? values.length === revisions &&
          values.every((list) => list.length === (perPlayer ? count : 1))
        : values.length === 0,
    );
  return fits ? { ok: true, analysis } : invalid('The analysis does not follow from the match.');
}
