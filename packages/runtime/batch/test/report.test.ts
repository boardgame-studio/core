import marks, { type Command, type State } from '@boardgame-studio/core-test-games/marks';
import swap from '@boardgame-studio/core-test-games/swap';
import {
  defineMetrics,
  findBots,
  type BotEntry,
  type GameMetric,
  type PlayerChoice,
} from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import {
  createReport,
  parseReport,
  runBatch,
  shareRange,
  type Experiment,
  type MatchRecord,
  type SimulationReport,
} from '../src/index.js';
import { binsFor, distributionOf } from '../src/statistics.js';

/** Plays the cells in this order, or the next free one. */
const plan = (id: string, cells: readonly number[]): BotEntry => ({
  id,
  name: `Plan ${id}`,
  bot: {
    chooseCommand: (choice: PlayerChoice<unknown, unknown>) => {
      const actions = choice.actions as readonly Command[];
      const wanted = cells.map((cell) => actions.find((action) => action.cell === cell));
      const chosen = wanted.find((action) => action !== undefined) ?? actions[0];
      if (!chosen) throw new Error('No cell is free.');
      return chosen;
    },
  },
});
/** The top row wins as the first player with 5 commands. */
const bots = findBots({
  default: [
    plan('row', [0, 1, 2]),
    plan('low', [3, 4, 8]),
    {
      id: 'broken',
      name: 'Broken',
      bot: {
        chooseCommand: () => {
          throw new Error('no');
        },
      },
    },
  ],
});
const owned: GameMetric<State> = {
  id: 'cells',
  name: 'Cells',
  description: 'The cells that a player holds.',
  perPlayer: true,
  best: 'highest',
  timeline: true,
  measure: ({ state }, playerId) => state.board.filter((owner) => owner === playerId).length,
};
const metrics = defineMetrics<State, { type: string }>([
  owned,
  {
    id: 'events',
    name: 'Events',
    description: 'All events of the match.',
    version: 3,
    measure: ({ events }) => events.length,
  },
  {
    id: 'middle',
    name: 'Has the middle',
    description: 'Whether the player holds the middle cell.',
    kind: 'flag',
    perPlayer: true,
    measure: ({ state }, playerId) => state.board[4] === playerId,
  },
  {
    id: 'size',
    name: 'Size',
    description: 'How full the board is.',
    kind: 'word',
    words: ['half', 'full'],
    measure: ({ state }) => (state.board.includes(null) ? 'half' : 'full'),
  },
]);

const info = {
  game: {
    id: 'marks',
    name: 'Marks',
    version: 1,
    contentHash: null,
    commit: 'abc',
    hasChanges: false,
  },
  botNames: ['A', 'B'],
  createdAt: new Date('2026-12-23T12:00:00Z'),
  duration: 5,
};
async function report(
  changes: Partial<Experiment> = {},
  tested: typeof metrics = metrics,
): Promise<[SimulationReport, MatchRecord[]]> {
  const experiment = { seed: 'r', matches: 4, bots: ['row', 'low'], ...changes };
  const records: MatchRecord[] = [];
  for await (const record of runBatch({ game: marks, bots, metrics: tested }, experiment))
    records.push(record);
  return [createReport({ ...info, experiment, metrics: tested }, records), records];
}
const find = (list: SimulationReport['summary']['distributions'], metric: string) =>
  list.find((distribution) => distribution.metric === metric);

describe('a report', () => {
  it('counts wins by seat, by bot, and by both', async () => {
    const [{ summary }] = await report({ rotateSeats: true });
    // "row" wins as the first player. As the second it blocks nobody: 3, 4, 5 wins first.
    expect(summary.endings).toEqual({ won: 4, withoutWinner: 0, unfinished: 0, failed: 0 });
    expect(summary.seats.map(({ played, wins }) => [played, wins])).toEqual([
      [4, 4 - (summary.seats[1]?.wins ?? 0)],
      [4, summary.seats[1]?.wins],
    ]);
    const grid = summary.botsBySeat.map((row) => row.map(({ played }) => played));
    expect(grid).toEqual([
      [2, 2],
      [2, 2],
    ]);
    const wins = summary.botsBySeat.flat().reduce((sum, cell) => sum + cell.wins, 0);
    expect(wins).toBe(4);
    expect(summary.botsBySeat[0]?.[0]?.wins).toBe(2);
  });

  it('describes the length of matches, the choices and the actions', async () => {
    const [{ summary }] = await report();
    expect(find(summary.distributions, 'commands')?.all).toMatchObject({
      count: 4,
      mean: 5,
      median: 5,
      deviation: 0,
      bins: [4],
    });
    expect(find(summary.distributions, 'turns')?.all?.mean).toBe(5);
    // The first player chooses from 9, 7 and 5 cells, and the second from 8 and 6.
    const choices = find(summary.distributions, 'choices');
    expect(choices?.seats.map((seat) => seat?.mean)).toEqual([7, 7]);
    expect(find(summary.distributions, 'forced')?.all?.mean).toBe(0);
    expect(find(summary.distributions, 'score')).toBeUndefined();
    expect(summary.choicesByPart.map((value) => value ?? '-')).toEqual([
      9,
      '-',
      8,
      '-',
      7,
      '-',
      6,
      '-',
      5,
      '-',
    ]);
    expect(summary.actions).toMatchObject([
      { type: 'PLACE_MARK', count: 20, matches: 4, seats: [12, 8], share: 1, winnersShare: 1 },
    ]);
    expect(summary.actions[0]?.parts.reduce((a, b) => a + b)).toBe(20);
    expect(summary.events).toEqual([{ type: 'MARK_PLACED', count: 20, matches: 4 }]);
  });

  it('has the metrics of the game, and follows them through the match', async () => {
    const [{ metrics, summary, matches }] = await report();
    expect(metrics.filter(({ source }) => source === 'game')).toEqual([
      {
        id: 'game.cells',
        name: 'Cells',
        version: 1,
        description: 'The cells that a player holds.',
        source: 'game',
        per: 'player',
        kind: 'number',
        timeline: true,
        best: 'highest',
      },
      expect.objectContaining({ id: 'game.events', version: 3, per: 'match' }),
      expect.objectContaining({ id: 'game.middle', kind: 'flag' }),
      expect.objectContaining({ id: 'game.size', kind: 'word' }),
    ]);
    expect(find(summary.distributions, 'game.cells')?.seats.map((s) => s?.mean)).toEqual([3, 2]);
    expect(find(summary.distributions, 'game.events')).toMatchObject({
      all: { mean: 5 },
      seats: [],
    });
    expect(matches[0]).toMatchObject({ winners: [0], metrics: { cells: [3, 2], events: [5] } });
    // The second player holds the middle in every match, and loses.
    expect(summary.words).toMatchObject([
      {
        metric: 'game.middle',
        rows: [
          { word: 'Yes', count: 4, share: 0.5, seats: [0, 4], bots: [0, 4], wins: { wins: 0 } },
          { word: 'No', count: 4, share: 0.5, seats: [4, 0], wins: { wins: 4, played: 4 } },
        ],
      },
      { metric: 'game.size', rows: [{ word: 'half', count: 4, wins: null }, { count: 0 }] },
    ]);

    const [timeline, ...others] = summary.timelines;
    expect(others).toEqual([]);
    expect(timeline?.seats[0]?.mean).toHaveLength(21);
    expect([timeline?.seats[0]?.mean[0], timeline?.seats[0]?.mean[20]]).toEqual([0, 3]);
    // Nobody is ahead at the start. Whoever is ahead later is the first player, who wins.
    expect(timeline?.leaderWins?.[0]).toBeNull();
    expect(timeline?.leaderWins?.[20]).toEqual({ matches: 4, rate: 1 });
  });

  it('names every metric that it has numbers for', async () => {
    const [{ metrics, summary }] = await report();
    const known = new Set(metrics.map(({ id }) => id));
    for (const { metric } of [...summary.distributions, ...summary.timelines])
      expect(known).toContain(metric);
    for (const { name, description, version } of metrics) {
      expect(name && description).toBeTruthy();
      expect(version).toBeGreaterThanOrEqual(1);
    }
  });

  it('keeps failed and unfinished matches out of the numbers, and lists them', async () => {
    const [failed] = await report({ bots: ['row', 'broken'] });
    expect(failed.summary).toMatchObject({
      endings: { won: 0, failed: 4 },
      failures: { BOT_FAILED: 4 },
      distributions: [],
      actions: [],
    });
    expect(failed.matches[1]).toMatchObject({
      seed: 'r#1',
      winners: null,
      turns: null,
      failure: { code: 'BOT_FAILED' },
    });
    const [short] = await report({ maxCommands: 2 });
    expect(short.summary.endings).toEqual({ won: 0, withoutWinner: 0, unfinished: 4, failed: 0 });
  });

  it('leaves out a metric that breaks, and says so', async () => {
    const nan = { id: 'nan', name: 'N', description: 'Not a number.', measure: () => NaN };
    const [{ matches, summary }] = await report({ matches: 2 }, [nan]);
    expect(matches[0]).toMatchObject({ failure: null, winners: [0], metrics: {} });
    expect(summary.problems).toEqual([
      {
        metric: 'game.nan',
        message: 'The metric "nan" failed: it returned NaN',
        matches: 2,
      },
    ]);
  });

  it('does not depend on the order of the records', async () => {
    const [ordered, records] = await report({ matches: 30, bots: ['Random', 'Random'] });
    const experiment = ordered.experiment as Experiment;
    const other = { ...info, experiment, metrics };
    expect(createReport(other, [...records].reverse())).toEqual(ordered);
  });

  it('comes back from a file as it was, and says what is wrong with another file', async () => {
    const [created] = await report({ matches: 10, bots: ['Random', 'Random'], rotateSeats: true });
    const data = JSON.parse(JSON.stringify(created)) as SimulationReport;
    expect(parseReport(data)).toEqual(created);
    expect(() => parseReport({ hello: 1 })).toThrow(/not a simulation report/);
    expect(() => parseReport({ ...data, formatVersion: 2 })).toThrow(/version 2/);
    expect(() => parseReport({ ...data, matches: [{ index: -1 }] })).toThrow(/not valid/);
  });

  it('works for a game with secrets and simultaneous choices', async () => {
    const experiment = { seed: 's', matches: 20, bots: ['Random', 'Random', 'Random'] };
    const records: MatchRecord[] = [];
    for await (const record of runBatch({ game: swap, bots: new Map() }, experiment))
      records.push(record);
    const { summary } = createReport({ ...info, experiment }, records);
    expect(summary.actions.map(({ type, count }) => [type, count])).toEqual([
      ['PLAY_CARD', 180],
      ['PASS_CARD', 60],
    ]);
    // All cards are passed in the first quarter of the match.
    expect(summary.actions[1]?.parts.slice(3)).toEqual(Array(7).fill(0));
    parseReport(createReport({ ...info, experiment }, records));
  });
});

describe('the statistics', () => {
  it('gives the range of a share', () => {
    const [low, high] = shareRange(50, 100);
    expect(low).toBeCloseTo(0.4038, 4);
    expect(high).toBeCloseTo(0.5962, 4);
    expect(shareRange(0, 10)[0]).toBe(0);
    expect(shareRange(10, 10)[1]).toBeCloseTo(1, 12);
    expect(shareRange(0, 0)).toEqual([0, 1]);
  });

  it.each([
    [[5], { start: 5, step: 1, count: 1 }],
    [[1, 2, 3], { start: 1, step: 1, count: 3 }],
    [[3, 98], { start: 0, step: 5, count: 20 }],
    [[0.5], { start: 0, step: 1, count: 1 }],
    [[-7, 12], { start: -7, step: 1, count: 20 }],
    [[], { start: 0, step: 1, count: 1 }],
  ])('chooses round bars for %j', (values, bins) => {
    expect(binsFor(values)).toEqual(bins);
  });

  it('puts every number into a bar', () => {
    for (const scale of [0.01, 0.37, 1, 250]) {
      const values = Array.from({ length: 200 }, (_item, index) => Math.sin(index) * scale);
      const bins = binsFor(values);
      expect(bins.count).toBeLessThanOrEqual(25);
      expect(distributionOf(values, bins)?.bins.reduce((a, b) => a + b)).toBe(200);
    }
  });

  it('finds the percentiles', () => {
    const values = Array.from({ length: 101 }, (_item, index) => 100 - index);
    const { mean, median, p5, p95, min, max, deviation } = distributionOf(
      values,
      binsFor(values),
    ) ?? { mean: 0 };
    expect({ mean, median, p5, p95, min, max }).toEqual({
      mean: 50,
      median: 50,
      p5: 5,
      p95: 95,
      min: 0,
      max: 100,
    });
    expect(deviation).toBeCloseTo(29.3, 1);
  });
});
