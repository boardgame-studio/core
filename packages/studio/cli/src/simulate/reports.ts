import { parseReport, type SimulationReport } from '@boardgame-studio/runtime-batch';
import { Problem } from '@boardgame-studio/studio-project';
import type { SaveInfo } from '@boardgame-studio/studio-protocol';
import { SaveStore } from '../server/saves.js';

/** Keeps the simulation reports of a game as JSON files in `.bgs/reports` of its folder. */
export class ReportStore {
  readonly #files: SaveStore;

  constructor(gameFolder: string) {
    this.#files = new SaveStore(gameFolder, '.bgs/reports');
  }

  /** The newest first. */
  list(): Promise<SaveInfo[]> {
    return this.#files.list();
  }

  /** Returns `null` when there is no such report. */
  async read(name: string): Promise<SimulationReport | null> {
    const json = await this.#files.read(name);
    if (json === null) return null;
    try {
      return parseReport(JSON.parse(json));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Problem(`The report "${name}" cannot be read: ${reason}`);
    }
  }

  /** Replaces an older report with the same name. */
  write(name: string, report: SimulationReport): Promise<void> {
    return this.#files.write(name, `${JSON.stringify(report)}\n`);
  }

  delete(name: string): Promise<void> {
    return this.#files.delete(name);
  }
}
