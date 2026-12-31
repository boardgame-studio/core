export {
  planMatch,
  type BatchGame,
  type BatchSeat,
  type Experiment,
  type MatchPlan,
} from './experiment.js';
export { describeMetrics, gameMetricId, PLATFORM_METRICS, type MetricInfo } from './metrics.js';
export type { Group, SimulationReport, Summary, Wins } from './format.js';
export { createReport, parseReport, type ReportInfo } from './report.js';
export {
  ANALYTICS_FILE,
  chartsOf,
  DEFAULT_ANALYTICS,
  fitAnalytics,
  parseAnalytics,
  type AnalyticsChart,
  type AnalyticsItem,
  type AnalyticsSettings,
  type FittedAnalytics,
} from './analytics.js';
export {
  drawChart,
  escape,
  format,
  percent,
  type Chart,
  type ChartSpec,
  type Series,
  type ShareRow,
  type Spread,
} from './charts.js';
export { combineReports, type CombinedMatch, type CombineOptions } from './summarize.js';
export {
  createView,
  plural,
  readable,
  viewOfSimulation,
  type ViewCard,
  type ViewSection,
  type ViewSource,
} from './view.js';
export {
  checkMatches,
  PLAY_CONTRACT_VERSION,
  playInSandbox,
  stoppedMatch,
  type PlayOutcome,
  type PlayRequest,
  type SimulatedMatch,
} from './play.js';
export {
  checkRecording,
  RECORD_CONTRACT_VERSION,
  recordInSandbox,
  type Recording,
  type RecordedStep,
  type RecordOutcome,
  type RecordRequest,
} from './record.js';
export {
  ANALYZE_CONTRACT_VERSION,
  analyzeInSandbox,
  checkAnalysis,
  type AnalyzeOutcome,
  type AnalyzeRequest,
} from './analyze.js';
export { pairViews, type PairedCard, type PairedSection } from './pair-views.js';
export { findKeyMatches, type KeyMatch, type KeyMatchReason } from './key-matches.js';
export { shareRange, type Distribution } from './statistics.js';
export {
  replayBatchMatch,
  runBatch,
  type BatchOptions,
  type MatchFailure,
  type MatchMove,
  type MatchRecord,
} from './run-batch.js';
