import type { ChartSpec } from './charts.js';
import type { ViewCard, ViewSection } from './view.js';

/** The same chart of two results. */
export interface PairedCard {
  readonly title: string;
  readonly description: string;
  /** `null` where a result has nothing to show, such as a metric that its game did not have. */
  readonly specs: readonly [ChartSpec | null, ChartSpec | null];
}
export interface PairedSection {
  readonly title: string;
  readonly cards: readonly PairedCard[];
}

/**
 * Puts the charts of two results beside each other, in the order of the first one. Both charts of a
 * pair have the same scale, the same order and the same colors, so that they can be compared by eye.
 */
export function pairViews(
  first: readonly ViewSection[],
  second: readonly ViewSection[],
): PairedSection[] {
  const left = keyed(first);
  const right = keyed(second);
  const sections = new Map<string, PairedCard[]>();
  const add = (section: string, { title, description }: ViewCard, specs: PairedCard['specs']) => {
    sections.set(section, [...(sections.get(section) ?? []), { title, description, specs }]);
  };
  for (const [key, { section, card }] of left) {
    const other = right.get(key);
    add(section, card, other ? align(card.spec, other.card.spec) : [card.spec, null]);
  }
  for (const [key, { section, card }] of right) {
    if (!left.has(key)) add(section, card, [null, card.spec]);
  }
  return [...sections].map(([title, cards]) => ({ title, cards }));
}

/** A game can show the same chart twice, so the key also says which one of them it is. */
function keyed(
  sections: readonly ViewSection[],
): Map<string, { readonly section: string; readonly card: ViewCard }> {
  const found = new Map<string, { section: string; card: ViewCard }>();
  for (const { title, cards } of sections) {
    for (const card of cards) {
      const base = `${card.metric} ${card.chart} ${card.by}`;
      let count = 1;
      while (found.has(`${base} ${count}`)) count += 1;
      found.set(`${base} ${count}`, { section: title, card });
    }
  }
  return found;
}

/** Gives two charts the same scale. Two of another type stay as they are. */
function align(a: ChartSpec, b: ChartSpec): readonly [ChartSpec, ChartSpec] {
  if (a.type === 'bars' && b.type === 'bars') {
    const ends = [a, b].flatMap(({ rows, even = 0 }) => [
      even,
      ...rows.map(({ share, range }) => range?.[1] ?? share),
    ]);
    const to = Math.max(...ends);
    const [mine, others] = sameOrder(a.rows, b.rows, ({ label }) => label);
    return [
      { ...a, rows: mine, to },
      { ...b, rows: others, to },
    ];
  }
  if (a.type === 'histogram' && b.type === 'histogram') return alignHistograms(a, b);
  if (a.type === 'spread' && b.type === 'spread') {
    const rows = [...a.rows, ...b.rows];
    const from = Math.min(...rows.map(({ p5 }) => p5));
    const to = Math.max(...rows.map(({ p95 }) => p95));
    const [mine, others] = sameOrder(a.rows, b.rows, ({ label }) => label);
    return [
      { ...a, rows: mine, from, to },
      { ...b, rows: others, from, to },
    ];
  }
  if (a.type === 'lines' && b.type === 'lines') return alignLines(a, b);
  if (a.type === 'stacked' && b.type === 'stacked') return alignStacks(a, b);
  if (a.type === 'pairs' && b.type === 'pairs') {
    const to = Math.max(...[...a.rows, ...b.rows].flatMap((row) => [row.a, row.b]));
    const [mine, others] = sameOrder(a.rows, b.rows, ({ label }) => label);
    return [
      { ...a, rows: mine, to },
      { ...b, rows: others, to },
    ];
  }
  if (a.type === 'table' && b.type === 'table') {
    const [mine, others] = sameOrder(a.rows, b.rows, ([label = '']) => label);
    return [
      { ...a, rows: mine },
      { ...b, rows: others },
    ];
  }
  return [a, b];
}

/** First what both have, in the order of the first one, so that equal rows are at the same height. */
function sameOrder<Row>(
  a: readonly Row[],
  b: readonly Row[],
  labelOf: (row: Row) => string,
): [Row[], Row[]] {
  const others = new Map(b.map((row) => [labelOf(row), row]));
  const known = new Set(a.map(labelOf));
  const both = a.filter((row) => others.has(labelOf(row)));
  return [
    [...both, ...a.filter((row) => !others.has(labelOf(row)))],
    [
      // In a list of its own: a row of a table is a list too, and would fall apart.
      ...both.flatMap((row) => {
        const other = others.get(labelOf(row));
        return other === undefined ? [] : [other];
      }),
      ...b.filter((row) => !known.has(labelOf(row))),
    ],
  ];
}

type Histogram = Extract<ChartSpec, { type: 'histogram' }>;
/** More bars than this are too thin beside another chart. */
const MOST_BARS = 40;

/**
 * Gives both the same bars. The steps are 1, 2 or 5 times a power of ten and start at a multiple of
 * themselves, so there is always a larger one that joins whole bars of both.
 */
function alignHistograms(a: Histogram, b: Histogram): readonly [Histogram, Histogram] {
  const low = Math.min(a.start, b.start);
  const high = Math.max(a.start + a.step * a.bins.length, b.start + b.step * b.bins.length);
  const startOf = (step: number) => Math.floor(low / step + 1e-9) * step;
  const countOf = (step: number) => Math.ceil((high - startOf(step)) / step - 1e-9);
  const largest = Math.max(a.step, b.step);
  const fits = (step: number) =>
    [a.step, b.step].every((own) => Math.abs(step / own - Math.round(step / own)) < 1e-6);
  let step = largest;
  for (let power = 1; !fits(step) || countOf(step) > MOST_BARS; power *= 10) {
    const larger = [2, 5, 10].map((factor) => factor * power * largest);
    step = larger.find((next) => fits(next) && countOf(next) <= MOST_BARS) ?? step;
  }
  const start = startOf(step);
  const join = ({ start: from, step: width, bins }: Histogram) => {
    const joined = Array<number>(countOf(step)).fill(0);
    bins.forEach((count, bar) => {
      const place = Math.floor((from + (bar + 0.5) * width - start) / step);
      joined[place] = (joined[place] ?? 0) + count;
    });
    return joined;
  };
  const [mine, others] = [join(a), join(b)];
  const largestShare = (bins: readonly number[]) => Math.max(...bins) / Math.max(1, sum(bins));
  const shareTo = Math.max(largestShare(mine), largestShare(others), 0.01);
  return [
    { ...a, start, step, bins: mine, shareTo },
    { ...b, start, step, bins: others, shareTo },
  ];
}

type Lines = Extract<ChartSpec, { type: 'lines' }>;

function alignLines(a: Lines, b: Lines): readonly [Lines, Lines] {
  const known = [a, b].flatMap(({ series, reference }) => [
    ...series.flatMap(({ values, band }) => [
      ...values,
      ...(band?.[0] ?? []),
      ...(band?.[1] ?? []),
    ]),
    reference?.value ?? null,
  ]);
  const numbers = known.filter((value) => value !== null);
  if (numbers.length === 0) return [a, b];
  const from = Math.min(...numbers, a.from ?? Infinity, b.from ?? Infinity);
  const to = Math.max(...numbers, a.to ?? -Infinity, b.to ?? -Infinity);
  return [
    { ...a, from, to },
    { ...b, from, to },
  ];
}

type Stacked = Extract<ChartSpec, { type: 'stacked' }>;
/** There are eight colors. */
const MOST_PARTS = 8;
const OTHERS = 'Others';

/** The color of a part comes from its place, so both get the same parts in the same places. */
function alignStacks(a: Stacked, b: Stacked): readonly [Stacked, Stacked] {
  const own = [...a.series, ...b.series].map(({ name }) => name).filter((name) => name !== OTHERS);
  const names = [...new Set(own)];
  const hasOthers =
    names.length > MOST_PARTS || [...a.series, ...b.series].some(({ name }) => name === OTHERS);
  const shown = hasOthers ? names.slice(0, MOST_PARTS - 1) : names;
  const give = (spec: Stacked): Stacked => {
    const countsOf = (isPart: (name: string) => boolean) =>
      spec.columns.map((_column, index) =>
        sum(spec.series.filter(({ name }) => isPart(name)).map(({ counts }) => counts[index] ?? 0)),
      );
    return {
      ...spec,
      series: [
        ...shown.map((name) => ({ name, counts: countsOf((other) => other === name) })),
        ...(hasOthers
          ? [{ name: OTHERS, counts: countsOf((other) => !shown.includes(other)) }]
          : []),
      ],
    };
  };
  return [give(a), give(b)];
}

const sum = (values: readonly number[]) => values.reduce((all, value) => all + value, 0);
