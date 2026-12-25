export { canonicalJson } from './canonical.js';
export {
  checkConformance,
  createInProcessProvider,
  playCase,
  type ConformanceCase,
  type ConformanceFailure,
  type ConformanceOptions,
  type ConformanceReport,
  type Transcript,
} from './conformance.js';
export {
  checkSize,
  checkStepRequest,
  checkStepResult,
  jsonBytes,
  type ExpectedGame,
} from './check.js';
export {
  checkDescription,
  describeBundle,
  type DescribeOutcome,
  type GameDescription,
  type TutorialInfo,
} from './describe.js';
export {
  executeStep,
  executeStepSafely,
  failureOf,
  gameOf,
  type BundleModules,
} from './execute.js';
export {
  checkMatchReport,
  checkReport,
  metricsOf,
  reportMatch,
  reportRequestSchema,
  type ReportOutcome,
  type ReportRequest,
} from './report.js';
export { runInSandbox } from './run.js';
export { DEFAULT_LIMITS, type ExecutionLimits } from './limits.js';
export { savedMatch as savedMatchSchema } from './messages.js';
export {
  SANDBOX_CONTRACT_VERSION,
  stepRequestSchema,
  stepResultSchema,
  type FailureCode,
  type StepFailure,
  type StepOutcome,
  type StepRequest,
  type StepResult,
  type StepRevision,
} from './messages.js';
export type { BundleSource, GameExecutionProvider } from './provider.js';
