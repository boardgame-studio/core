import { rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseReport, type SimulationReport } from '@boardgame-studio/runtime-batch';
import { Problem } from '@boardgame-studio/studio-project';
import { saveNameSchema, type SaveInfo } from '@boardgame-studio/studio-protocol';
import { SaveStore } from '../server/saves.js';

const REPORTS = '.bgs/reports';

/** Keeps the simulation reports of a game as JSON files in `.bgs/reports` of its folder. */
export class ReportStore {
  readonly #files: SaveStore;
  readonly #folder: string;

  constructor(gameFolder: string) {
    this.#files = new SaveStore(gameFolder, REPORTS);
    this.#folder = path.join(gameFolder, REPORTS);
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

  /** Keeps the page of a report beside it, and returns its file. */
  async writePage(name: string, html: string): Promise<string> {
    // Writing the report has checked the folder and the name.
    const file = this.#pageOf(name);
    await writeFile(file, html);
    return file;
  }

  async delete(name: string): Promise<void> {
    await this.#files.delete(name);
    await rm(this.#pageOf(name), { force: true });
  }

  isName(name: string): boolean {
    return saveNameSchema.safeParse(name).success;
  }

  /** The file of a report. */
  fileOf(name: string): string {
    return path.join(this.#folder, `${name}.json`);
  }

  #pageOf(name: string): string {
    return path.join(this.#folder, `${name}.html`);
  }
}
