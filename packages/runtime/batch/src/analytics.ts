import { PlatformError, z } from '@boardgame-studio/sdk';
import type { MetricInfo } from './metrics.js';

/** The name of the settings file, in the folder of the game. */
export const ANALYTICS_FILE = 'analytics.json';

const CHARTS = [
  'bars',
  'grid',
  'histogram',
  'leader',
  'spread',
  'table',
  'timeline',
  'winners',
] as const;
const text = (length: number) => z.string().trim().min(1).max(length);
const metricId = z.string().regex(/^(?:game\.)?[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/, {
  error: 'Expected the ID of a metric, such as "turns", or "game.gold" for one of the game.',
});

const showSchema = z.union([
  /** Every chart of a metric. */
  metricId,
  z.strictObject({
    metric: metricId,
    /** Only this chart. */
    chart: z.enum(CHARTS).optional(),
    /** Only split in this way. */
    by: z.enum(['all', 'seat', 'bot']).optional(),
    /** Instead of the title and the text of the metric. */
    title: text(80).optional(),
    description: text(400).optional(),
  }),
]);

const analyticsSchema = z.strictObject({
  $schema: z.string().optional(),
  version: z.literal(1),
  sections: z
    .array(z.strictObject({ title: text(60), show: z.array(showSchema).min(1).max(40) }))
    .max(20)
    .default([]),
  /** Metrics that no section names and that nobody needs to see. */
  hide: z.array(metricId).default([]),
  /** Shows the metrics that no section names, after the sections. */
  others: z.boolean().default(true),
});

/**
 * The content of `analytics.json`: which numbers of a game to show, in what order, and with which
 * charts. It holds no code, so any page can read it, and it can change without a new release.
 */
export type AnalyticsSettings = z.infer<typeof analyticsSchema>;
export type AnalyticsChart = (typeof CHARTS)[number];
export type AnalyticsItem = z.infer<typeof showSchema>;

export const DEFAULT_ANALYTICS: AnalyticsSettings = {
  version: 1,
  sections: [],
  hide: [],
  others: true,
};

/** The charts that a metric can have. */
export function chartsOf({
  id,
  source,
  per,
  kind,
  timeline,
  best,
}: MetricInfo): readonly AnalyticsChart[] {
  if (source === 'platform') {
    const own: Partial<Record<string, readonly AnalyticsChart[]>> = {
      'win-rate': ['bars', 'grid', 'timeline'],
      endings: ['bars'],
      actions: ['bars', 'timeline', 'winners'],
      events: ['table'],
      choices: ['timeline', 'spread', 'histogram'],
    };
    const found = own[id];
    if (found) return found;
  }
  if (kind !== 'number') return per === 'player' ? ['bars', 'winners'] : ['bars'];
  return [
    ...(timeline === true ? (['timeline'] as const) : []),
    ...(timeline === true && best !== undefined ? (['leader'] as const) : []),
    ...(per === 'player' ? (['spread'] as const) : []),
    'histogram',
  ];
}

/**
 * Checks the parsed JSON of `analytics.json` for a game with these metrics. Throws a
 * `PlatformError` with the code `INVALID_ANALYTICS` that names every problem.
 */
export function parseAnalytics(json: unknown, metrics: readonly MetricInfo[]): AnalyticsSettings {
  const settings = readSettings(json);
  const known = new Map(metrics.map((metric) => [metric.id, metric]));
  const problems = new Set<string>();
  const check = (id: string, chart?: AnalyticsChart) => {
    const metric = known.get(id);
    if (!metric) {
      const own = known.has(`game.${id}`) ? ` Did you mean "game.${id}"?` : '';
      problems.add(`There is no metric "${id}".${own}`);
    } else if (chart !== undefined && !chartsOf(metric).includes(chart)) {
      const charts = chartsOf(metric)
        .map((name) => `"${name}"`)
        .join(', ');
      problems.add(`The metric "${id}" has no chart "${chart}". It has: ${charts}.`);
    }
  };
  for (const { show } of settings.sections) {
    for (const item of show) {
      if (typeof item === 'string') check(item);
      else check(item.metric, item.chart);
    }
  }
  settings.hide.forEach((id) => {
    check(id);
  });
  if (problems.size > 0) throw invalid([...problems].join('\n'));
  return settings;
}

/** The settings for a build that can be older than them, and what it lacks. */
export interface FittedAnalytics {
  readonly settings: AnalyticsSettings;
  /** What the settings name and the build does not have: a metric, or a chart as `game.gold (leader)`. */
  readonly missing: readonly string[];
}

/**
 * Reads the parsed JSON of `analytics.json` for any build of the game. The file belongs to the game
 * as it is now, so an earlier build can lack a metric or a chart. The view leaves those out. Throws a
 * `PlatformError` with the code `INVALID_ANALYTICS` only when the file itself is wrong.
 */
export function fitAnalytics(json: unknown, metrics: readonly MetricInfo[]): FittedAnalytics {
  const settings = readSettings(json);
  const known = new Map(metrics.map((metric) => [metric.id, metric]));
  const missing = new Set<string>();
  for (const item of settings.sections.flatMap(({ show }) => show)) {
    const { metric: id, chart } =
      typeof item === 'string' ? { metric: item, chart: undefined } : item;
    const metric = known.get(id);
    if (!metric) missing.add(id);
    else if (chart !== undefined && !chartsOf(metric).includes(chart)) {
      missing.add(`${id} (${chart})`);
    }
  }
  // Nobody misses what is hidden.
  return { settings, missing: [...missing] };
}

function readSettings(json: unknown): AnalyticsSettings {
  const result = analyticsSchema.safeParse(json);
  if (!result.success) throw invalid(z.prettifyError(result.error));
  return result.data;
}

function invalid(problem: string): PlatformError {
  return new PlatformError('INVALID_ANALYTICS', `${ANALYTICS_FILE} has problems:\n${problem}`);
}
