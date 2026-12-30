import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseReport, type SimulationReport } from '@boardgame-studio/runtime-batch';
import { z } from '@boardgame-studio/sdk';
import { Problem } from '@boardgame-studio/studio-project';
import {
  nameOfTime,
  saveNameSchema,
  titleSchema,
  type SaveInfo,
} from '@boardgame-studio/studio-protocol';
import { SaveStore } from '../server/saves.js';

/**
 * Keeps the simulation reports of a game as JSON files, each with the version that played, such as in
 * `.bgs/0.3.0/simulations`. A report is found by its name in all versions. The newest one wins.
 */
export class ReportStore {
  readonly #files: SaveStore;

  constructor(gameFolder: string) {
    this.#files = new SaveStore(gameFolder, 'simulations');
  }

  /** The newest first. */
  list(): Promise<SaveInfo[]> {
    return this.#files.list();
  }

  /** Returns `null` when there is no such report. */
  async read(name: string): Promise<SimulationReport | null> {
    if (!this.isName(name)) {
      throw new Problem(saveNameSchema.safeParse(name).error?.issues[0]?.message ?? name);
    }
    const found = (await this.list()).find((report) => report.name === name);
    return found ? this.readOf(found.version, name) : null;
  }

  /** The report of one version. Returns `null` when there is none. */
  async readOf(version: string, name: string): Promise<SimulationReport | null> {
    const json = await this.#files.read(version, name);
    if (json === null) return null;
    try {
      return parseReport(JSON.parse(json));
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Problem(`The report "${name}" cannot be read: ${reason}`);
    }
  }

  /** A name for a report of this time. Two short runs can start in the same second. */
  async nameOf(date: Date): Promise<string> {
    const known = new Set((await this.list()).map(({ name }) => name));
    const first = nameOfTime(date);
    let name = first;
    for (let count = 2; known.has(name); count += 1) name = `${first} (${count})`;
    return name;
  }

  /** Replaces an older report with the same name in the same version. */
  write(version: string, name: string, report: SimulationReport): Promise<void> {
    return this.#files.write(version, name, `${JSON.stringify(report)}\n`);
  }

  /** Keeps the page of a report beside it, and returns its file. */
  async writePage(version: string, name: string, html: string): Promise<string> {
    // Writing the report has checked the folder and the name.
    const file = `${this.#files.placeOf(version, name)}.html`;
    await writeFile(file, html);
    return file;
  }

  async deletePage(version: string, name: string): Promise<void> {
    await rm(`${this.#files.placeOf(version, name)}.html`, { force: true });
  }

  async delete(version: string, name: string): Promise<void> {
    await this.#files.delete(version, name);
    await this.deletePage(version, name);
    await rm(this.#titleOf(version, name), { force: true });
  }

  /**
   * What the designer calls a report, or `null`. It is beside the report and not in it, because the
   * platform knows a report by the hash of its content.
   */
  async readTitle(version: string, name: string): Promise<string | null> {
    const text = await readFile(this.#titleOf(version, name), 'utf8').catch(() => null);
    return titleSchema.nullable().catch(null).parse(text);
  }

  /** An empty title takes it away. */
  async writeTitle(version: string, name: string, title: string): Promise<void> {
    const parsed = titleSchema.or(z.literal('')).safeParse(title.trim());
    if (!parsed.success) throw new Problem(parsed.error.issues[0]?.message ?? 'Take another name.');
    const file = this.#titleOf(version, name);
    if (parsed.data === '') {
      await rm(file, { force: true });
      return;
    }
    if ((await this.#files.read(version, name)) === null) {
      throw new Problem(`There is no result "${name}".`);
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, parsed.data);
  }

  #titleOf(version: string, name: string): string {
    return `${this.#files.placeOf(version, name)}.title.txt`;
  }

  isName(name: string): boolean {
    return saveNameSchema.safeParse(name).success;
  }

  /** The file of a report. */
  fileOf(version: string, name: string): string {
    return `${this.#files.placeOf(version, name)}.json`;
  }
}
