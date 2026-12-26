import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import marks, { type State } from '@boardgame-studio/core-test-games/marks';
import {
  createReport,
  runBatch,
  type Experiment,
  type MatchRecord,
  type SimulationReport,
} from '@boardgame-studio/runtime-batch';
import { defineMetrics } from '@boardgame-studio/sdk';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { renderReportPage } from '../src/simulate/report-page.js';
import { ReportStore } from '../src/simulate/reports.js';

const EVIL = '<img src=x onerror="alert(1)">';
const metrics = defineMetrics<State, unknown>([
  {
    id: 'cells',
    name: `Cells ${EVIL}`,
    description: `Held cells ${EVIL}`,
    perPlayer: true,
    best: 'highest',
    timeline: true,
    measure: ({ state }, playerId) => state.board.filter((owner) => owner === playerId).length,
  },
  {
    id: 'middle',
    name: 'Has the middle',
    description: 'Whether the player holds the middle cell.',
    kind: 'flag',
    perPlayer: true,
    measure: ({ state }, playerId) => state.board[4] === playerId,
  },
]);

async function create(changes: Partial<Experiment> = {}): Promise<SimulationReport> {
  const experiment = { seed: EVIL, matches: 40, bots: ['Random', 'Random'], ...changes };
  const records: MatchRecord[] = [];
  for await (const record of runBatch({ game: marks, bots: new Map(), metrics }, experiment))
    records.push(record);
  return createReport(
    {
      game: {
        id: 'marks',
        name: `Marks ${EVIL}`,
        version: 1,
        contentHash: null,
        commit: 'abcdef1234567890',
        hasChanges: true,
      },
      experiment,
      botNames: [EVIL, EVIL],
      metrics,
      createdAt: new Date('2026-12-23T12:00:00Z'),
      duration: 1500,
    },
    records,
  );
}

describe('the page of a report', () => {
  it('shows the charts, their tables, and where the numbers come from', async () => {
    const page = renderReportPage(await create({ rotateSeats: true }));
    for (const text of [
      'Wins by seat',
      'How the win rate settles',
      'Turns',
      'does the leader win?',
    ])
      expect(page).toContain(text);
    expect(page).toContain('abcdef1234, with changes');
    expect(page).toContain('40 matches of bots, not of people');
    expect(page.match(/<svg /g)?.length).toBe(page.match(/<div class="plot">/g)?.length);
    expect(page.match(/<details>/g)?.length).toBeGreaterThan(5);
    expect(page).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('needs nothing from outside, and never runs text from the game', async () => {
    const page = renderReportPage(await create());
    expect(page).not.toMatch(/https?:|<link|<img|@import|url\(/);
    expect(page.match(/<script/g)).toHaveLength(1);
    const script = /<script>([^]*)<\/script>/.exec(page)?.[1] ?? '';
    const hash = createHash('sha256').update(script).digest('base64');
    expect(page).toContain(
      `default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-${hash}'`,
    );
  });

  it.each([
    ['one match', { matches: 1 }],
    ['no finished match', { matches: 3, maxCommands: 1 }],
  ])('works for %s', async (_name, changes) => {
    const page = renderReportPage(await create(changes));
    expect(page).toContain('Simulation report');
    expect(page).not.toMatch(/NaN|Infinity|undefined/);
  });

  it('leaves out charts without data, and lists failed matches', async () => {
    const report = await create({ matches: 2 });
    const failed: SimulationReport = {
      ...report,
      matches: report.matches.map((match) => ({
        ...match,
        winners: null,
        failure: { code: 'BOT_FAILED', message: EVIL },
      })),
      summary: {
        ...report.summary,
        endings: { won: 0, withoutWinner: 0, unfinished: 0, failed: 2 },
        failures: { BOT_FAILED: 2 },
        distributions: [],
        timelines: [],
        words: [],
        actions: [],
        events: [],
        choicesByPart: report.summary.choicesByPart.map(() => null),
      },
    };
    const page = renderReportPage(failed);
    expect(page).toContain('Failed matches');
    expect(page).toContain('Bot failed: 2');
    expect(page).not.toContain('<svg ');
    expect(page).not.toContain('<img');
  });
});

describe('the store of reports', () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(path.join(tmpdir(), 'bgs-reports-'));
  });
  afterEach(() => rm(folder, { recursive: true }));

  it('gives two results of the same second a name each', async () => {
    const store = new ReportStore(folder);
    const report = await create({ matches: 1 });
    const time = new Date(2026, 0, 2, 3, 4, 5);
    const names: string[] = [];
    for (let count = 0; count < 3; count += 1) {
      const name = await store.nameOf(time);
      names.push(name);
      await store.write('0.1.0', name, report);
    }
    expect(names).toEqual(['', ' (2)', ' (3)'].map((end) => `2026-01-02 03-04-05${end}`));
  });

  it('keeps reports in the folder of the game', async () => {
    const store = new ReportStore(folder);
    const report = await create({ matches: 5 });
    expect(await store.read('night')).toBeNull();
    await store.write('0.1.0', 'night', report);
    expect((await store.list()).map(({ name }) => name)).toEqual(['night']);
    expect(await store.read('night')).toEqual(report);
    expect(existsSync(path.join(folder, '.bgs/0.1.0/simulations/night.json'))).toBe(true);
    await store.delete('0.1.0', 'night');
    expect(await store.list()).toEqual([]);
  });

  it('explains a damaged file, and refuses names that lead elsewhere', async () => {
    const store = new ReportStore(folder);
    await mkdir(path.join(folder, '.bgs/0.1.0/simulations'), { recursive: true });
    await writeFile(path.join(folder, '.bgs/0.1.0/simulations/old.json'), '{"a":1}');
    await writeFile(path.join(folder, '.bgs/0.1.0/simulations/cut.json'), '{"a":');
    await expect(store.read('old')).rejects.toThrow(/"old" cannot be read: .*not a simulation/);
    await expect(store.read('cut')).rejects.toThrow(/"cut" cannot be read/);
    await expect(store.read('../secret')).rejects.toThrow(/Use letters/);
  });
});
