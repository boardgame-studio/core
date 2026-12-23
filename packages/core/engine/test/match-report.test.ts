import marks, { type State } from '@boardgame-studio/core-test-games/marks';
import { defineGame, defineMetrics } from '@boardgame-studio/sdk';
import { describe, expect, it } from 'vitest';
import { createMatchReport, createSession, parseMatchReport } from '../src/index.js';

const place = (cell: number) => ({ type: 'PLACE_MARK' as const, cell });
/** The first player takes the top row: cells 0, 1 and 2. */
function play(cells: readonly number[], undo = false) {
  const session = createSession(marks, { players: ['p1', 'p2'], seed: 's', allowUndo: true });
  cells.forEach((cell, index) => {
    if (undo && index === 1) {
      session.submit('p2', place(8));
      session.undo();
    }
    const result = session.submit(index % 2 === 0 ? 'p1' : 'p2', place(cell));
    if (!result.ok) throw new Error(result.error.message);
  });
  return session.save();
}
const WIN = [0, 3, 1, 4, 2];
const metrics = defineMetrics<State, { type: string }>([
  {
    id: 'cells',
    name: 'Cells',
    description: 'The cells of a player.',
    perPlayer: true,
    timeline: true,
    measure: ({ state }, id) => state.board.filter((owner) => owner === id).length,
  },
  {
    id: 'events',
    name: 'Events',
    description: 'All events so far.',
    timeline: true,
    measure: ({ events }) => events.length,
  },
]);

describe('the report of a match', () => {
  it('says how it ended, what players did, and what the game tracks', () => {
    const report = createMatchReport(marks, play(WIN), { metrics, bots: { p2: 'easy' } });
    expect(report).toMatchObject({
      game: { id: marks.id, version: marks.version },
      ending: 'finished',
      failure: null,
      winners: [0],
      commands: 5,
      turns: 5,
      timeouts: 0,
      duration: null,
      players: [
        { bot: null, commands: 3, decisions: 3, choices: 9 + 7 + 5, forced: 0, thinking: null },
        { bot: 'easy', commands: 2, decisions: 2, choices: 8 + 6, forced: 0, thinking: null },
      ],
      events: { MARK_PLACED: 5 },
      metrics: { cells: { version: 1, values: [3, 2] }, events: { values: [5] } },
      problems: [],
    });
    expect(report.actions.map(({ seat, parts }) => [seat, parts])).toEqual([
      [0, [1, 0, 0, 0, 1, 0, 0, 0, 1, 0]],
      [1, [0, 0, 1, 0, 0, 0, 1, 0, 0, 0]],
    ]);
    expect(report.metrics.cells?.timeline).toHaveLength(21);
    expect(report.metrics.cells?.timeline?.[0]).toEqual([0, 0]);
    expect(report.metrics.events?.timeline?.map(([value]) => value)).toEqual([
      0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5,
    ]);
  });

  it('measures how long people think, with the times of the host', () => {
    const { duration, players } = createMatchReport(marks, play(WIN), {
      bots: { p2: 'easy' },
      times: [1000, 1500, 1600, 3600, 3700, 3800],
    });
    expect(duration).toBe(2800);
    expect(players.map(({ thinking }) => thinking)).toEqual([[500, 2000, 100], null]);
    const partly = createMatchReport(marks, play(WIN), { times: [0, null, 40, 60, 70, 90] });
    expect(partly.players.map(({ thinking }) => thinking)).toEqual([[20, 20], [10]]);
  });

  it('leaves out what was undone', () => {
    const plain = createMatchReport(marks, play(WIN), { metrics });
    expect(createMatchReport(marks, play(WIN, true), { metrics })).toEqual(plain);
  });

  it('goes up to the last command of a match that broke or was left', () => {
    const half = play(WIN.slice(0, 3));
    const failure = { code: 'BOT_FAILED', message: 'no' };
    expect(createMatchReport(marks, half, { metrics, failure })).toMatchObject({
      ending: 'failed',
      failure,
      winners: null,
      commands: 3,
      metrics: { cells: { values: [2, 1] } },
    });
    expect(createMatchReport(marks, half).ending).toBe('stopped');
    expect(createMatchReport(marks, half, { ending: 'abandoned' }).ending).toBe('abandoned');
    // A match with a result is finished, whatever the host says.
    expect(createMatchReport(marks, play(WIN), { ending: 'abandoned' }).ending).toBe('finished');
    expect(createMatchReport(marks, play([]), { metrics })).toMatchObject({
      commands: 0,
      metrics: { cells: { values: [0, 0] } },
    });
  });

  it('keeps the rest when one metric breaks', () => {
    const broken = {
      id: 'broken',
      name: 'Broken',
      description: 'Breaks.',
      measure: () => {
        throw new Error('no such card');
      },
    };
    const report = createMatchReport(marks, play(WIN), { metrics: [broken, ...metrics] });
    expect(report.problems).toEqual([
      { metric: 'broken', message: 'The metric "broken" failed: no such card' },
    ]);
    expect(Object.keys(report.metrics)).toEqual(['cells', 'events']);
  });

  it('finds rules that are not deterministic', () => {
    let calls = 0;
    const moody = defineGame({
      ...marks,
      getGameResult: (state) => {
        calls += 1;
        return calls > 6 ? { winners: [] } : marks.getGameResult(state);
      },
    });
    const report = createMatchReport(moody, play([0, 1, 2, 3, 4, 5, 7]));
    expect(report).toMatchObject({ ending: 'failed', failure: { code: 'REPLAY_DIFFERS' } });
  });

  it('comes back from a file, and says what is wrong with another one', () => {
    const report = createMatchReport(marks, play(WIN), { metrics, times: [0, 1, 2, 3, 4, 5] });
    expect(parseMatchReport(JSON.parse(JSON.stringify(report)))).toEqual(report);
    expect(() => parseMatchReport(play(WIN))).toThrow(/not a match report/);
    expect(() => parseMatchReport({ ...report, formatVersion: 9 })).toThrow(/version 9/);
    expect(() => parseMatchReport({ ...report, commands: -1 })).toThrow(/not valid/);
  });
});
