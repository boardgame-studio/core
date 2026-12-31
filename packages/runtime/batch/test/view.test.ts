import marks, { type State } from '@boardgame-studio/core-test-games/marks';
import { createMatchReport, createSession } from '@boardgame-studio/core-engine';
import { defineMetrics } from '@boardgame-studio/sdk';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  combineReports,
  createReport,
  createView,
  describeMetrics,
  drawChart,
  fitAnalytics,
  parseAnalytics,
  runBatch,
  viewOfSimulation,
  type MatchRecord,
  type ViewSource,
} from '../src/index.js';

const metrics = defineMetrics<State, unknown>([
  {
    id: 'cells',
    name: 'Cells',
    description: 'The cells that a player holds.',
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
const infos = describeMetrics(metrics);
const parse = (json: object) => parseAnalytics({ version: 1, ...json }, infos);

let source: ViewSource;
beforeAll(async () => {
  const experiment = { seed: 'v', matches: 60, bots: ['Random', 'Random'], rotateSeats: true };
  const records: MatchRecord[] = [];
  for await (const record of runBatch({ game: marks, bots: new Map(), metrics }, experiment))
    records.push(record);
  const game = {
    id: 'marks',
    name: 'Marks',
    version: 1,
    contentHash: null,
    commit: null,
    hasChanges: null,
  };
  source = viewOfSimulation(
    createReport(
      { game, experiment, botNames: ['A', 'B'], metrics, createdAt: new Date(0), duration: 1 },
      records,
    ),
  );
});
const outline = (view: ReturnType<typeof createView>) =>
  view.map(({ title, cards }) => [
    title,
    ...cards.map(({ metric, chart, by }) => `${metric} ${chart} ${by}`),
  ]);

describe('analytics.json', () => {
  it('fills in the defaults', () => {
    expect(parse({})).toEqual({ version: 1, sections: [], hide: [], others: true });
  });

  it('names every problem, and helps with the ID of a metric of the game', () => {
    expect(() =>
      parse({
        sections: [{ title: 'A', show: ['cells', { metric: 'turns', chart: 'leader' }] }],
        hide: ['nothing'],
      }),
    ).toThrow(
      `analytics.json has problems:
There is no metric "cells". Did you mean "game.cells"?
The metric "turns" has no chart "leader". It has: "histogram".
There is no metric "nothing".`,
    );
    expect(() => parse({ section: [] })).toThrow(/section/);
    expect(() => parseAnalytics({ version: 2 }, infos)).toThrow(/version/);
  });

  it('fits a build that lacks some of it', () => {
    const show = ['game.gold', { metric: 'turns', chart: 'leader' }, 'turns'];
    const json = { version: 1, sections: [{ title: 'A', show }], hide: ['old'], others: false };
    const { settings, missing } = fitAnalytics(json, infos);
    expect(missing).toEqual(['game.gold', 'turns (leader)']);
    expect(outline(createView(source, settings))).toEqual([['A', 'turns histogram all']]);
    expect(() => fitAnalytics({ version: 2 }, infos)).toThrow(/version/);
  });
});

describe('the view of many matches', () => {
  it('shows everything when nobody chose', () => {
    expect(outline(createView(source))).toEqual([
      ['Who wins', 'win-rate bars seat', 'win-rate timeline seat', 'endings bars all'],
      ['Length', 'turns histogram all', 'commands histogram all'],
      ['Decisions', 'choices timeline all', 'choices spread seat', 'forced spread seat'],
      ['Actions', 'events table all'],
      [
        'Metrics of the game',
        'game.cells timeline seat',
        'game.cells leader all',
        'game.cells spread seat',
        'game.middle bars all',
        'game.middle winners all',
      ],
    ]);
  });

  it('puts the chosen charts first, and the others after them', () => {
    const settings = parse({
      sections: [
        {
          title: 'The middle',
          show: [
            { metric: 'game.middle', chart: 'winners', title: 'Is it worth it?' },
            { metric: 'choices', chart: 'histogram' },
          ],
        },
      ],
      hide: ['forced', 'events', 'commands'],
    });
    const view = createView(source, settings);
    expect(outline(view)).toEqual([
      ['The middle', 'game.middle winners all', 'choices histogram all'],
      ['Who wins', 'win-rate bars seat', 'win-rate timeline seat', 'endings bars all'],
      ['Length', 'turns histogram all'],
      [
        'Metrics of the game',
        'game.cells timeline seat',
        'game.cells leader all',
        'game.cells spread seat',
      ],
    ]);
    expect(view[0]?.cards[0]?.title).toBe('Is it worth it?');
    expect(outline(createView(source, { ...settings, others: false }))).toHaveLength(1);
  });

  it('splits by bot when the bots differ', () => {
    const view = outline(createView({ ...source, mixed: true }));
    expect(view[0]).toEqual(
      expect.arrayContaining(['win-rate bars bot', 'win-rate grid bot', 'win-rate bars seat']),
    );
    const only = parse({
      sections: [{ title: 'Bots', show: [{ metric: 'game.cells', by: 'bot' }] }],
      others: false,
    });
    expect(outline(createView({ ...source, mixed: true }, only))).toEqual([
      ['Bots', 'game.cells timeline bot', 'game.cells spread bot'],
    ]);
  });

  it('is plain data, and every chart can be drawn', () => {
    const view = createView({ ...source, mixed: true });
    expect(JSON.parse(JSON.stringify(view))).toEqual(view);
    for (const { title, spec } of view.flatMap(({ cards }) => cards)) {
      const { svg, table } = drawChart(title, spec);
      expect(svg === null).toBe(spec.type === 'table');
      expect(svg ?? '').not.toMatch(/NaN|undefined|Infinity/);
      expect(table.rows.length).toBeGreaterThan(0);
      for (const row of table.rows) expect(row).toHaveLength(table.head.length);
    }
  });
});

describe('combining the reports of real matches', () => {
  it('groups the seats in any way, and counts matches that were left', () => {
    const play = (cells: readonly number[]) => {
      const session = createSession(marks, { players: ['p1', 'p2'], seed: 's' });
      cells.forEach((cell, index) => {
        session.submit(index % 2 === 0 ? 'p1' : 'p2', { type: 'PLACE_MARK', cell });
      });
      return session.save();
    };
    const won = createMatchReport(marks, play([0, 3, 1, 4, 2]), { metrics });
    const left = createMatchReport(marks, play([0, 3]), { metrics, ending: 'abandoned' });
    const broken = createMatchReport(marks, play([0]), { failure: { code: 'X', message: 'x' } });
    // Group 0 is people, and group 1 is a bot. One match had two people.
    const summary = combineReports(
      [
        { report: won, entries: [0, 1] },
        { report: won, entries: [0, 0] },
        { report: left, entries: [0, 1] },
        { report: broken, entries: [0, 1] },
      ],
      { seats: 2, groups: 2, metrics: infos },
    );
    expect(summary).toMatchObject({
      matches: 4,
      endings: { won: 2, withoutWinner: 0, unfinished: 1, failed: 1 },
      failures: { X: 1 },
      seats: [{ wins: 2 }, { wins: 0 }],
      bots: [
        { played: 3, wins: 2 },
        { played: 1, wins: 0 },
      ],
    });
  });
});
