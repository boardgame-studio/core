import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { parseReport, type SimulationReport } from '@boardgame-studio/runtime-batch';
import { Problem } from '@boardgame-studio/studio-project';
import { ReportStore } from '../simulate/reports.js';
import { uploadReport, type Platform } from './platform.js';

/** Sends a report, and says in a few lines where to read it. Throws a `Problem`. */
export async function upload(platform: Platform, report: SimulationReport): Promise<string> {
  const { page, release, created } = await uploadReport(platform, report);
  return [
    `${created ? 'Uploaded' : 'The platform has this result already'}: ${page}`,
    ...(release === null
      ? [
          'The platform does not have this build yet. The result finds it when you upload the build.',
        ]
      : []),
  ].join('\n');
}

/**
 * Finds a report by its name in the game folder, or by its `.json` file. The default is the newest.
 * Throws a `Problem`.
 */
export async function findReport(
  folder: string,
  wanted: string | undefined,
): Promise<{ readonly name: string; readonly report: SimulationReport }> {
  if (wanted?.endsWith('.json')) return { name: wanted, report: await readFrom(wanted) };
  const store = new ReportStore(path.resolve(folder));
  const names = (await store.list()).map(({ name }) => name);
  const name = wanted ?? names[0];
  if (name === undefined) {
    throw new Problem('There are no reports in this folder. Run bgs simulate first.');
  }
  const report = await store.read(name);
  if (report === null) {
    const latest = names.slice(0, 5).map((item) => `"${item}"`);
    throw new Problem(
      `There is no report "${name}".${latest.length > 0 ? ` The latest are: ${latest.join(', ')}.` : ''}`,
    );
  }
  return { name, report };
}

async function readFrom(file: string): Promise<SimulationReport> {
  try {
    return parseReport(JSON.parse(await readFile(file, 'utf8')));
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Problem(`The report ${file} cannot be read: ${reason}`);
  }
}
