import { PlatformError } from './errors.js';
import type { PlayerId } from './player.js';

/** What a metric can look at. It sees every secret, because no player sees the values. */
export interface MetricContext<State, Event> {
  readonly state: State;
  /** Every event since the start of the match, without those that were undone. */
  readonly events: readonly Event[];
  readonly players: readonly PlayerId[];
}

/** What a report keeps of a metric. `null` means that there was nothing to measure. */
export type MetricValue = number | boolean | string | null;

interface MetricBase {
  /** Lowercase words with hyphens, such as `cards-left`. */
  readonly id: string;
  /** What a person reads above the values, such as `Cards left`. */
  readonly name: string;
  /** Says exactly what is measured, so that two people read the values in the same way. */
  readonly description: string;
  /** Increase it when the same match would give another value. The default is 1. */
  readonly version?: number;
}

interface NumberMetric {
  readonly kind?: 'number';
  /** Follows the number through the match, and not only at the end. */
  readonly timeline?: boolean;
}
/** Yes or no. */
interface FlagMetric {
  readonly kind: 'flag';
}
interface WordMetric {
  readonly kind: 'word';
  /** Every word that `measure` can return. */
  readonly words: readonly string[];
}

/** One value for the whole match. */
interface OfMatch<State, Event, Value> {
  readonly perPlayer?: false;
  measure(context: MetricContext<State, Event>): Value | null;
}
/** One value for each player. */
interface OfPlayer<State, Event, Value> {
  readonly perPlayer: true;
  measure(context: MetricContext<State, Event>, playerId: PlayerId): Value | null;
}
interface Best {
  /**
   * Which number is good for a player. With `timeline`, reports then show how often the player who
   * is ahead also wins.
   */
  readonly best?: 'highest' | 'lowest';
}

/** Something of the game that every match report keeps, such as the cards that are left. */
export type GameMetric<State = unknown, Event = unknown> = MetricBase &
  (
    | (NumberMetric & OfMatch<State, Event, number>)
    | (NumberMetric & Best & OfPlayer<State, Event, number>)
    | (FlagMetric & (OfMatch<State, Event, boolean> | OfPlayer<State, Event, boolean>))
    | (WordMetric & (OfMatch<State, Event, string> | OfPlayer<State, Event, string>))
  );

/** The limits of a list of metrics. Every match report holds all of them. */
export const METRIC_LIMITS = {
  count: 50,
  words: 20,
  name: 60,
  description: 300,
  word: 40,
} as const;

/**
 * Lists what the reports of a game keep of its state. The module under `metrics` in `game.json` has
 * this list as its default export. Throws a `PlatformError` with the code `INVALID_METRICS` when the
 * list has a mistake.
 */
export function defineMetrics<State, Event>(
  metrics: readonly GameMetric<State, Event>[],
): readonly GameMetric<State, Event>[] {
  checkMetrics(metrics);
  return metrics;
}

/** The metrics of a game, from its metrics module. */
export function findMetrics(module: Readonly<Record<string, unknown>>): readonly GameMetric[] {
  checkMetrics(module.default);
  return module.default;
}

/** A metric as plain data, without its code, for a program that only shows the values. */
export interface MetricDescription {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly version?: number | undefined;
  readonly kind?: 'number' | 'flag' | 'word' | undefined;
  readonly perPlayer?: boolean | undefined;
  readonly timeline?: boolean | undefined;
  readonly best?: 'highest' | 'lowest' | undefined;
  readonly words?: readonly string[] | undefined;
}

/** Describes the metrics of a game, in its order. */
export function describeGameMetrics(metrics: readonly GameMetric[]): MetricDescription[] {
  return metrics.map((metric) => ({
    id: metric.id,
    name: metric.name.trim(),
    description: metric.description.trim(),
    version: metric.version ?? 1,
    kind: metric.kind ?? 'number',
    perPlayer: metric.perPlayer === true,
    ...('timeline' in metric && metric.timeline ? { timeline: true } : {}),
    ...('best' in metric ? { best: metric.best } : {}),
    ...(metric.kind === 'word' ? { words: [...metric.words] } : {}),
  }));
}

const METRIC_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

function checkMetrics(list: unknown): asserts list is readonly GameMetric[] {
  if (!Array.isArray(list)) {
    throw invalid('The metrics of a game must be a list from "defineMetrics".');
  }
  if (list.length > METRIC_LIMITS.count) {
    throw invalid(`A game can have at most ${String(METRIC_LIMITS.count)} metrics.`);
  }
  const ids = new Set<unknown>();
  for (const [index, entry] of (list as readonly unknown[]).entries()) {
    if (typeof entry !== 'object' || entry === null) {
      throw invalid(`Metric ${String(index + 1)} must be an object.`);
    }
    const { id, name, description, version, kind, words, measure } = entry as Record<
      string,
      unknown
    >;
    if (typeof id !== 'string' || !METRIC_ID.test(id) || id.length > METRIC_LIMITS.name) {
      throw invalid(
        `Metric ${String(index + 1)} needs an "id" of lowercase words with hyphens, such as "cards-left".`,
      );
    }
    if (ids.has(id)) throw invalid(`Two metrics have the ID "${id}".`);
    ids.add(id);
    const refuse = (problem: string) => invalid(`The metric "${id}" ${problem}.`);
    if (!isText(name, METRIC_LIMITS.name)) {
      throw refuse(`needs a "name" of at most ${String(METRIC_LIMITS.name)} characters`);
    }
    if (!isText(description, METRIC_LIMITS.description)) {
      throw refuse(
        `needs a "description" of at most ${String(METRIC_LIMITS.description)} characters`,
      );
    }
    if (version !== undefined && !(Number.isSafeInteger(version) && Number(version) >= 1)) {
      throw refuse('needs a "version" that is an integer from 1');
    }
    if (kind !== undefined && !['number', 'flag', 'word'].includes(kind as string)) {
      throw refuse('has an unknown "kind". It can be "number", "flag" or "word"');
    }
    if (kind === 'word') {
      const valid =
        Array.isArray(words) &&
        words.length > 0 &&
        words.length <= METRIC_LIMITS.words &&
        new Set(words).size === words.length &&
        words.every((word) => isText(word, METRIC_LIMITS.word));
      if (!valid) {
        throw refuse(`needs "words": 1 to ${String(METRIC_LIMITS.words)} different short texts`);
      }
    }
    if (typeof measure !== 'function') throw refuse('needs a "measure" function');
  }
}

const isText = (value: unknown, length: number) =>
  typeof value === 'string' && value.trim() !== '' && value.length <= length;

function invalid(message: string): PlatformError {
  return new PlatformError('INVALID_METRICS', message);
}

/** Measures a metric: one value, or one for each player. Throws a `PlatformError` on a mistake. */
export function measureMetric<State, Event>(
  metric: GameMetric<State, Event>,
  context: MetricContext<State, Event>,
): MetricValue[] {
  const check = (value: MetricValue): MetricValue => {
    const fits =
      value === null ||
      (metric.kind === 'flag'
        ? typeof value === 'boolean'
        : metric.kind === 'word'
          ? metric.words.includes(value as string)
          : Number.isFinite(value));
    if (fits) return value;
    throw new Error(`it returned ${typeof value === 'string' ? `"${value}"` : String(value)}`);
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
