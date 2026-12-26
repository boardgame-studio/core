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
  const text = await readFile(path.join(gameFolder, ANALYTICS_FILE), 'utf8').catch(() => 'null');
  let analytics: unknown = null;
  try {
    analytics = JSON.parse(text);
  } catch {
    // The build explains a damaged file. The result still shows, with every chart.
  }
  return { report, analytics };
}

const read = (
  store: ReportStore,
  version: string,
  name: string,
): Promise<SimulationReport | null> => store.readOf(version, name).catch(() => null);
