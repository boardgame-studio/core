import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ANALYTICS_FILE, type SimulationReport } from '@boardgame-studio/runtime-batch';
import type { SimulationInfo, SimulationResult } from '@boardgame-studio/studio-protocol';
import type { ReportStore } from '../simulate/reports.js';

/** More would make the page slow, because each file is read. */
const LISTED = 100;

/** Describes the newest results. A file that cannot be read is left out. */
export async function listSimulations(store: ReportStore): Promise<SimulationInfo[]> {
  const newest = (await store.list()).slice(0, LISTED);
  const infos = await Promise.all(
    newest.map(async (info) => {
      const report = await read(store, info.version, info.name);
      if (!report) return [];
      const { botNames, summary, experiment } = report;
      return [
        {
          ...info,
          title: await store.readTitle(info.version, info.name),
          bots: botNames,
          matches: summary.matches,
          planned: experiment.matches,
          failed: summary.endings.failed,
        },
      ];
    }),
  );
  return infos.flat();
}

/** Reads a result, with what the game says about its charts now. `null` when there is none. */
export async function readSimulation(
  store: ReportStore,
  gameFolder: string,
  version: string,
  name: string,
): Promise<SimulationResult | null> {
  const report = await store.readOf(version, name);
  if (report === null) return null;
  return { report, analytics: await readAnalyticsFile(gameFolder) };
}

/** The JSON of `analytics.json`, or `null`. The build explains a damaged file, so here it is as none. */
export async function readAnalyticsFile(gameFolder: string): Promise<unknown> {
  const text = await readFile(path.join(gameFolder, ANALYTICS_FILE), 'utf8').catch(() => 'null');
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

const read = (
  store: ReportStore,
  version: string,
  name: string,
): Promise<SimulationReport | null> => store.readOf(version, name).catch(() => null);
