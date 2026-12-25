import type { ExecutionLimits } from './limits.js';
import type { DescribeOutcome } from './describe.js';
import type { ReportOutcome, ReportRequest } from './report.js';
import type { StepOutcome, StepRequest } from './messages.js';

/**
 * The code of a bundle that a provider runs: the text of its modules, as the bundle
 * holds them. The trusted side has checked the bundle's hashes before.
 */
export interface BundleSource {
  /** The `contentHash` of the bundle's manifest. A provider names its sandbox by it. */
  readonly contentHash: string;
  readonly rules: string;
  /** `null` when the game has no bots. */
  readonly bots: string | null;
  /** The text of `metrics.js`. Nothing when the game tracks nothing. */
  readonly metrics?: string | null;
  /** The text of `tutorial.js`. Nothing when the game has no tutorial. */
  readonly tutorial?: string | null;
}

/**
 * Runs the steps of a bundle somewhere the bundle cannot harm: a worker thread, a Dynamic Worker,
 * or later gVisor. A provider keeps no match state; everything a step needs is in the request.
 *
 * It enforces `limits.cpuMs` itself, and returns the result untouched. The caller checks it with
 * `checkStepResult` before it commits anything.
 */
export interface GameExecutionProvider {
  /** For logs, such as `node-worker` or `cloudflare-dynamic-worker`. */
  readonly name: string;
  step(bundle: BundleSource, request: StepRequest, limits: ExecutionLimits): Promise<StepOutcome>;
  /**
   * Asks a bundle for its bots, options, metrics and tutorial with `describeBundle`. The caller checks the result with
   * `checkDescription`. A bundle always gives the same description, so a host can keep it.
   */
  describe(bundle: BundleSource, limits: ExecutionLimits): Promise<DescribeOutcome>;
  /**
   * Makes the report of a match with `reportMatch`. The caller checks the result with
   * `checkReport`. It plays the whole match again, so it can need more time than a step.
   */
  report(
    bundle: BundleSource,
    request: ReportRequest,
    limits: ExecutionLimits,
  ): Promise<ReportOutcome>;
}
