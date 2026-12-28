import type { AnalysisRow } from '@boardgame-studio/core-engine';
import { describe, expect, it } from 'vitest';
import { arrangeRows, changeAt, leadersAt, lineOf } from '../src/panels/analysis.js';

const row = (id: string, change: Partial<AnalysisRow> = {}): AnalysisRow => ({
  id,
  name: id,
  description: `What ${id} is.`,
  kind: 'number',
  perPlayer: true,
  timeline: false,
  best: null,
  values: [],
  problem: null,
  ...change,
});
const rows = [row('turns'), row('commands'), row('choices'), row('game.gold'), row('game.wood')];
const read = (analytics: unknown) =>
  arrangeRows(rows, analytics).map(({ title, rows: own }) => [title, ...own.map(({ id }) => id)]);

describe('the order of the numbers of a match', () => {
  const plain = [
    ['Every game', 'turns', 'commands', 'choices'],
    ['This game', 'game.gold', 'game.wood'],
  ];

  it('is a plain one without a file, or with one that does not fit', () => {
    expect(read(null)).toEqual(plain);
    expect(read({ version: 1, hide: ['game.stone'] })).toEqual(plain);
  });

  it('follows the sections, once for each number, and hides what the file hides', () => {
    const sections = [
      { title: 'Winning', show: ['win-rate'] },
      {
        title: 'Riches',
        show: [{ metric: 'game.wood', title: 'Does wood win?' }, 'game.wood', 'turns'],
      },
    ];
    expect(read({ version: 1, sections, hide: ['commands'] })).toEqual([
      ['Every game', 'choices'],
      ['Riches', 'game.wood', 'turns'],
      ['More of this game', 'game.gold'],
    ]);
    expect(read({ version: 1, sections, others: false })).toEqual([
      ['Riches', 'game.wood', 'turns'],
    ]);
  });
});

describe('a number of a match', () => {
  const gold = row('game.gold', {
    best: 'highest',
    values: [
      [1, 1],
      [3, 1],
      [3, null],
    ],
  });

  it('has a change since the revision before', () => {
    expect([0, 1, 2].map((revision) => changeAt(gold, revision, 0))).toEqual([null, 2, null]);
    expect(changeAt(gold, 2, 1)).toBeNull();
  });

  it('says who is ahead, and nobody when all are equal', () => {
    expect([0, 1, 2].map((revision) => leadersAt(gold, revision))).toEqual([[], [0], []]);
    expect(leadersAt({ ...gold, best: 'lowest' }, 1)).toEqual([1]);
    expect(leadersAt({ ...gold, best: null }, 1)).toEqual([]);
  });

  it('is a line on the same scale for all players, with few points', () => {
    expect(lineOf(gold, 0)).toEqual([
      [0, 1],
      [0.5, 0],
      [1, 0],
    ]);
    expect(lineOf(gold, 1)).toEqual([
      [0, 1],
      [0.5, 1],
    ]);
    const long = { ...gold, values: Array.from({ length: 2000 }, (_, index) => [index, 0]) };
    expect(lineOf(long, 0)).toHaveLength(201);
    expect(lineOf(long, 0).at(-1)).toEqual([1, 0]);
    expect(lineOf({ ...gold, values: [[2, 2]] }, 0)).toEqual([[0, 0.5]]);
  });
});
