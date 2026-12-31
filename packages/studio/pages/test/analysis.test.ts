import type { AnalysisRow } from '@boardgame-studio/core-engine';
import { describe, expect, it } from 'vitest';
import {
  arrangeRows,
  changesOf,
  defaultGraphs,
  leadersAt,
  pathOf,
  rangeOf,
} from '../src/panels/analysis.js';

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

  it('is a plain one without a file, or with a damaged one', () => {
    expect(read(null)).toEqual(plain);
    expect(read({ version: 2, hide: ['turns'] })).toEqual(plain);
  });

  it('leaves out what an older version of the game does not measure', () => {
    const sections = [
      { title: 'Stone', show: ['game.stone'] },
      { title: 'Riches', show: ['game.stone', 'game.wood'] },
    ];
    expect(read({ version: 1, sections, hide: ['game.old', 'commands'], others: false })).toEqual([
      ['Riches', 'game.wood'],
    ]);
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

  it('says at which moves it changes', () => {
    expect(changesOf(gold, 0)).toEqual([1]);
    expect(changesOf(gold, 1)).toEqual([2]);
  });

  it('says who is ahead, and nobody when all are equal', () => {
    expect([0, 1, 2].map((revision) => leadersAt(gold, revision))).toEqual([[], [0], []]);
    expect(leadersAt({ ...gold, best: 'lowest' }, 1)).toEqual([1]);
    expect(leadersAt({ ...gold, best: null }, 1)).toEqual([]);
  });

  it('is a line with steps, on the same scale for all players', () => {
    expect(rangeOf(gold)).toEqual({ low: 1, high: 3 });
    expect(pathOf(gold, 0)).toBe('M0 1H1V0H2');
    // It ends where the number does.
    expect(pathOf(gold, 1)).toBe('M0 1H2');
    expect(pathOf({ ...gold, values: [[null], [2], [2]] }, 0)).toBe('M1 0.5H2');
    expect(pathOf({ ...gold, values: [['red']] }, 0)).toBe('');
  });
});

describe('the graphs at first', () => {
  const read = (...all: AnalysisRow[]) => defaultGraphs([{ title: '', rows: all }]);

  it('are those that the game wants, or its first ones', () => {
    const [wood, ore] = [row('game.wood', { timeline: true }), row('game.ore')];
    expect(read(row('turns'), wood, ore)).toEqual(['game.wood']);
    expect(read(row('turns'), ore)).toEqual(['game.ore']);
    expect(read(row('turns'), row('choices'))).toEqual(['turns', 'choices']);
  });
});
