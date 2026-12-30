export { z } from 'zod';
export {
  BOT_LIMITS,
  defineBots,
  describeBots,
  findBots,
  isBot,
  offerBots,
  RANDOM_BOT,
  randomBot,
  type AnyBot,
  type Bot,
  type BotEntry,
  type BotInfo,
  type PlayerChoice,
} from './bot.js';
export { findAssets } from './assets.js';
export {
  findBreakingChanges,
  mayBreak,
  nextBreakingVersion,
  type GameFacts,
} from './breaking-changes.js';
export {
  dealCards,
  drawCards,
  removeCards,
  viewHands,
  type Hands,
  type HandView,
} from './cards.js';
export {
  addResources,
  addScore,
  createScores,
  removeResources,
  type ResourceCounts,
  type Scores,
} from './counts.js';
export { assignColors, pieceColorSchema, type PieceColor } from './colors.js';
export { PlatformError } from './errors.js';
export {
  defineGame,
  type CommandContext,
  type GameCommand,
  type GameDefinition,
  type GameEvent,
  type SetupContext,
  type SpectatorRules,
  TAKE_BACK,
  type Move,
  type TakeBack,
} from './game-definition.js';
export {
  createGrid,
  getCell,
  getLines,
  isInsideGrid,
  setCell,
  type Grid,
  type GridPosition,
} from './grid.js';
export { findNonJson, isJsonValue, type JsonValue } from './json.js';
export { describeEventByDefault, type DescribeEvent, type EventContext } from './log.js';
export {
  gameVersion,
  parseManifest,
  type GameManifest,
  type ManifestResult,
  type RendererEntry,
  type WrittenManifest,
} from './manifest.js';
export {
  completeManifest,
  isStandardPlace,
  listUnusedPlaces,
  type CompletedManifest,
  type GameFolder,
} from './game-folder.js';
export {
  BUNDLE_MANIFEST,
  BUNDLE_VERSION,
  contentOfBundle,
  nameBundle,
  parseBundleManifest,
  type BundleManifest,
  type BundleManifestResult,
} from './bundle-manifest.js';
export {
  describeGameMetrics,
  defineMetrics,
  findMetrics,
  measureMetric,
  METRIC_LIMITS,
  type GameMetric,
  type MetricContext,
  type MetricValue,
  type MetricDescription,
} from './metrics.js';
export { describeOptions, noOptions, type NoOptions } from './options.js';
export { finishPhaseFor, isPhaseFinished, startPhase, type Phase } from './phases.js';
export {
  parsePluginManifest,
  PLUGIN_LEVELS,
  type PluginManifest,
  type PluginManifestResult,
} from './plugin-manifest.js';
export { SPECTATOR_ID, type PlayerId } from './player.js';
export type { Random, WeightedChoice } from './random.js';
export { resultFromScores, type GameResult } from './result.js';
export {
  createRandom,
  restoreRandom,
  type RandomState,
  type SeededRandom,
} from './seeded-random.js';
export type { GameTimer, TimeLimit } from './timer.js';
export type { GameGuide, Lesson } from './lesson.js';
export {
  defineTutorial,
  findTutorial,
  getTutorialId,
  guideBot,
  teachGame,
  TUTORIAL_LIMITS,
  type AnyTutorial,
  type TaughtState,
  type Tutorial,
  type TutorialMoment,
  type TutorialOf,
  type TutorialStep,
} from './tutorial.js';
export { accept, reject, type RuleError, type TransitionResult } from './transition.js';
export {
  createTurnOrder,
  getPlayerAfter,
  nextTurn,
  reverseTurns,
  startRound,
  type TurnOrder,
} from './turns.js';
