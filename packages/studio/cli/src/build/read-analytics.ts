import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  ANALYTICS_FILE,
  describeMetrics,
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
  const file = path.join(folder, ANALYTICS_FILE);
  if (!existsSync(file)) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Problem(`${file} is not valid JSON: ${(error as Error).message}`);
  }
  return toProblem(() => parseAnalytics(json, describeMetrics(metrics)));
}
