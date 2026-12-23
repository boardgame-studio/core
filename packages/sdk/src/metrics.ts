import { PlatformError } from './errors.js';
import type { PlayerId } from './player.js';

/** What a metric can look at. It sees every secret, because no player sees the numbers. */
export interface MetricContext<State, Event> {
  readonly state: State;
  /** Every event since the start of the match. */
  readonly events: readonly Event[];
  readonly players: readonly PlayerId[];
}

interface MetricBase {
  /** Lowercase words with hyphens, such as `cards-left`. */
  readonly id: string;
  /** What a person reads above the numbers, such as `Cards left`. */
  readonly name: string;
  /** Says exactly what is counted, so that two people read the numbers in the same way. */
  readonly description: string;
  /** Increase it when the same match would give another number. The default is 1. */
  readonly version?: number;
  /** Follows the number through the match, and not only at the end. */
  readonly timeline?: boolean;
}

/** One number for the whole match. */
export interface MatchMetric<State, Event> extends MetricBase {
  readonly perPlayer?: false;
  /** Returns `null` when a match has no such number. */
  measure(context: MetricContext<State, Event>): number | null;
}

/** One number for each player. */
export interface PlayerMetric<State, Event> extends MetricBase {
  readonly perPlayer: true;
  /**
   * Which number is good for a player. With `timeline`, a report then shows how often the player
   * who is ahead also wins.
   */
  readonly best?: 'highest' | 'lowest';
  measure(context: MetricContext<State, Event>, playerId: PlayerId): number | null;
}

/** A number of the game that simulations collect, such as the cards that are left. */
export type GameMetric<State = unknown, Event = unknown> =
  MatchMetric<State, Event> | PlayerMetric<State, Event>;

const METRIC_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** Says what is wrong with the metrics of a game, or returns `null`. */
export function findMetricProblem(metrics: readonly GameMetric<never, never>[]): string | null {
  const ids = new Set<string>();
  for (const { id, name, description, version = 1 } of metrics) {
    if (!METRIC_ID.test(id)) return `the metric ID "${id}" must be lowercase words with hyphens`;
    if (ids.has(id)) return `two metrics have the ID "${id}"`;
    ids.add(id);
    if (name.trim() === '' || description.trim() === '') {
      return `the metric "${id}" needs a name and a description`;
    }
    if (!Number.isSafeInteger(version) || version < 1) {
      return `the version of the metric "${id}" must be an integer from 1`;
    }
  }
  return null;
}

/** Measures a metric: one number, or one for each player. Throws a `PlatformError` on a mistake. */
export function measureMetric<State, Event>(
  metric: GameMetric<State, Event>,
  context: MetricContext<State, Event>,
): (number | null)[] {
  const check = (value: number | null) => {
    if (value === null || Number.isFinite(value)) return value;
    throw new Error(`it returned ${String(value)}`);
  };
  try {
    return metric.perPlayer === true
      ? context.players.map((playerId) => check(metric.measure(context, playerId)))
      : [check(metric.measure(context))];
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    throw new PlatformError('METRIC_FAILED', `The metric "${metric.id}" failed: ${message}`, {
      cause,
    });
  }
}
