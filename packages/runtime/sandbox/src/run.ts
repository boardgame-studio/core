import { describeBundle, type DescribeOutcome } from './describe.js';
import { executeStepSafely, type BundleModules } from './execute.js';
import type { ExecutionLimits } from './limits.js';
import type { StepOutcome } from './messages.js';
import { reportMatch, type ReportOutcome } from './report.js';

/**
 * Answers one call to a sandbox, from inside it: `null` asks for the description of the game, a
 * request of the kind `report` for a match report, and any other request is a step.
 */
export async function runInSandbox(
  modules: BundleModules,
  input: unknown,
  limits: ExecutionLimits,
): Promise<StepOutcome | DescribeOutcome | ReportOutcome> {
  if (input === null) return describeBundle(modules);
  if (typeof input === 'object' && 'kind' in input && input.kind === 'report') {
    return reportMatch(modules, input);
  }
  return executeStepSafely(modules, input, limits);
}
