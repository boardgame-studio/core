export {
  planMatch,
  type BatchGame,
  type BatchSeat,
  type Experiment,
  type MatchPlan,
} from './experiment.js';
export type { ActionData, MatchData, MetricData, SeatData } from './collect.js';
export { describeMetrics, gameMetricId, PLATFORM_METRICS, type MetricInfo } from './metrics.js';
export type { Group, SimulationReport, Summary, Wins } from './format.js';
export { createReport, parseReport, type ReportInfo } from './report.js';
export { shareRange, type Distribution } from './statistics.js';
export {
  replayBatchMatch,
  runBatch,
  type BatchOptions,
  type MatchFailure,
  type MatchRecord,
} from './run-batch.js';
