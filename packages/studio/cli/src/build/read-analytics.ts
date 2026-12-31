import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  ANALYTICS_FILE,
  describeMetrics,
  fitAnalytics,
  parseAnalytics,
  type AnalyticsSettings,
} from '@boardgame-studio/runtime-batch';
import type { GameMetric } from '@boardgame-studio/sdk';
import { Problem } from '@boardgame-studio/studio-project';
import { toProblem } from './load-bundle.js';

/** Reads and checks `analytics.json`. A game without it gets every chart. */
export async function readAnalytics(
  folder: string,
  metrics: readonly GameMetric[],
): Promise<AnalyticsSettings | undefined> {
  const json = readJson(folder);
  if (json === undefined) return undefined;
  return toProblem(() => parseAnalytics(json, describeMetrics(metrics)));
}

/**
 * Reads `analytics.json` for a build that can be older than it. Nothing in it stops the work: `log`
 * gets what the build lacks, or why the file cannot be used.
 */
export async function readAnalyticsFor(
  folder: string,
  metrics: readonly GameMetric[],
  log: (line: string) => void,
): Promise<AnalyticsSettings | undefined> {
  try {
    const json = readJson(folder);
    if (json === undefined) return undefined;
    const { settings, missing } = await toProblem(() =>
      fitAnalytics(json, describeMetrics(metrics)),
    );
    if (missing.length > 0) log(`This build does not measure: ${missing.join(', ')}.`);
    return settings;
  } catch (error) {
    if (!(error instanceof Problem)) throw error;
    log(`The page shows the usual charts. ${error.message}`);
    return undefined;
  }
}

function readJson(folder: string): unknown {
  const file = path.join(folder, ANALYTICS_FILE);
  if (!existsSync(file)) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Problem(`${file} is not valid JSON: ${(error as Error).message}`);
  }
  return json;
}
