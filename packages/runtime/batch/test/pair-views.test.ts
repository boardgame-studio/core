import { describe, expect, it } from 'vitest';
import { drawChart, pairViews, type ChartSpec, type ViewCard } from '../src/index.js';

const cardOf = (spec: ChartSpec, metric = 'm'): ViewCard => ({
  ...{ metric, chart: 'bars', by: 'all', title: `The ${metric}`, description: 'Text', spec },
});
const section = (...cards: ViewCard[]) => [{ title: 'Section', cards }];
/** The two charts of the only pair. */
function pair<Type extends ChartSpec['type']>(
  a: Extract<ChartSpec, { type: Type }>,
  b: Extract<ChartSpec, { type: Type }>,
) {
  const specs = pairViews(section(cardOf(a)), section(cardOf(b)))[0]?.cards[0]?.specs;
  return specs as [typeof a, typeof b];
}
const histogram = (start: number, step: number, bins: number[]) =>
  ({ type: 'histogram', unit: 'Turns', start, step, bins, median: start }) as const;
const row = (label: string, share: number) => ({ label, share, detail: '' });
const sum = (bins: readonly number[]) => bins.reduce((all, count) => all + count, 0);

describe('two views beside each other', () => {
  it('have every chart, also one that only one of them has', () => {
    const table: ChartSpec = { type: 'table', head: ['x'], rows: [] };
    const first = section(cardOf(table, 'both'), cardOf(table, 'both'), cardOf(table, 'mine'));
    const second = [
      ...section(cardOf(table, 'both'), cardOf(table, 'new')),
      { title: 'More', cards: [cardOf(table, 'last')] },
    ];
    const shown = pairViews(first, second).map(({ title, cards }) => [
      title,
      cards.map((card) => [card.title, ...card.specs.map((spec) => spec !== null)]),
    ]);
    expect(shown).toEqual([
      [
        'Section',
        [
          ['The both', true, true],
          ['The both', true, false],
          ['The mine', true, false],
          ['The new', false, true],
        ],
      ],
      ['More', [['The last', false, true]]],
    ]);
  });

  it('put the same rows at the same place, on one scale', () => {
    const [a, b] = pair(
      { type: 'bars', rows: [row('A', 0.2), row('B', 0.1), row('C', 0.1)] },
      { type: 'bars', rows: [row('D', 0.1), row('C', 0.6), row('A', 0.3)], even: 0.5 },
    );
    expect(a.rows.map(({ label }) => label)).toEqual(['A', 'C', 'B']);
    expect(b.rows.map(({ label }) => label)).toEqual(['A', 'C', 'D']);
    expect([a.to, b.to]).toEqual([0.6, 0.6]);
    const ticksOf = (spec: ChartSpec) =>
      [...(drawChart('x', spec, 420).svg ?? '').matchAll(/class="tick">(\d+%)</g)].map(
        ([, tick]) => tick,
      );
    expect(ticksOf(a)).toEqual(ticksOf(b));
  });

  it('keep the rows of a table whole', () => {
    const table = (...rows: string[][]) =>
      ({ type: 'table', head: ['Event', 'Count'], rows }) as const;
    const [a, b] = pair(table(['Won', '1'], ['Lost', '2']), table(['Lost', '3'], ['Won', '4']));
    expect(a.rows).toEqual([
      ['Won', '1'],
      ['Lost', '2'],
    ]);
    expect(b.rows).toEqual([
      ['Won', '4'],
      ['Lost', '3'],
    ]);
  });

  it.each([
    [histogram(10, 1, [1, 2, 3]), histogram(12, 1, [4, 4]), 1],
    [histogram(10, 2, [1, 2, 3]), histogram(15, 5, [4, 4]), 10],
    [histogram(0.5, 0.1, [1, 2, 3]), histogram(0, 0.2, [4, 0, 4]), 0.2],
    // The two are far apart.
    [histogram(10, 1, [5, 5]), histogram(500, 1, [3]), 20],
  ])('give two histograms the same bars and lose no match', (one, other, step) => {
    const [a, b] = pair(one, other);
    expect(a.step).toBeCloseTo(step);
    expect([b.start, b.step, b.bins.length, b.shareTo]).toEqual([
      ...[a.start, a.step, a.bins.length, a.shareTo],
    ]);
    expect(a.start).toBeLessThanOrEqual(Math.min(one.start, other.start) + 1e-9);
    expect([sum(a.bins), sum(b.bins)]).toEqual([sum(one.bins), sum(other.bins)]);
    expect(drawChart('x', a, 420).svg).toContain('0%</text>');
  });

  it('give two lines one scale, with their bands', () => {
    const lines = (values: number[], high: number) =>
      ({
        type: 'lines',
        series: [{ name: 'S', values, band: [values, values.map(() => high)] }],
        points: ['0%', '100%'],
        axis: 'Part',
      }) as const;
    const [a, b] = pair(lines([1, 2], 9), lines([-4, 3], 5));
    expect([a.from, a.to, b.from, b.to]).toEqual([-4, 9, -4, 9]);
  });

  it('give the parts of a stack the same colors', () => {
    const stack = (counts: Record<string, number>) =>
      ({
        type: 'stacked',
        series: Object.entries(counts).map(([name, count]) => ({ name, counts: [count] })),
        columns: ['10%'],
        axis: 'Part',
      }) as const;
    const [a, b] = pair(stack({ Move: 5, Take: 2 }), stack({ Take: 7, Pass: 1 }));
    const partsOf = ({ series }: typeof a) => series.map(({ name, counts }) => [name, counts[0]]);
    expect(partsOf(a)).toEqual(Object.entries({ Move: 5, Take: 2, Pass: 0 }));
    expect(partsOf(b)).toEqual(Object.entries({ Move: 0, Take: 7, Pass: 1 }));

    const many = Object.fromEntries(['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => [name, 1]));
    const [long, short] = pair(stack({ ...many, Others: 4 }), stack({ X: 3, Y: 2, A: 1 }));
    expect(long.series.map(({ name }) => name)).toEqual([...Object.keys(many), 'Others']);
    expect(partsOf(short).at(-1)).toEqual(['Others', 5]);
  });
});
