/**
 * Small charts as SVG text. They need no library and no script. Every mark has its exact values in
 * `data-tip`, which a page can show on hover and on focus, and every chart comes with a table of the
 * same numbers. The colors come from the classes: `fill-1` to `fill-8`, `heat-0` to `heat-6`, and so on.
 */

export const escape = (text: string): string =>
  text.replace(/[&<>"']/g, (character) => `&#${character.charCodeAt(0)};`);

/** A number for a person: 1,284, 12.4 or 0.031. */
export function format(value: number | null | undefined): string {
  if (value === null || value === undefined) return '–';
  const size = Math.abs(value);
  const digits = Number.isInteger(value) || size >= 100 ? 0 : size >= 1 ? 1 : 3;
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}
export const percent = (share: number): string =>
  `${(share * 100).toFixed(share > 0 && share < 0.1 ? 1 : 0)}%`;

export interface Chart {
  readonly svg: string | null;
  /** The names of the series with their colors, from 1. Empty for a single series. */
  readonly legend?: readonly { readonly name: string; readonly color: number }[];
  readonly table: {
    readonly head: readonly string[];
    readonly rows: readonly (readonly string[])[];
  };
}

/** The usual width. Everything is drawn for the width, so the texts keep their size. */
const USUAL_WIDTH = 560;
const LABEL = 132;
const ROW = 34;

const tip = (text: string) =>
  `data-tip="${escape(text)}" tabindex="0" role="img" aria-label="${escape(text)}"`;
const at = (value: number) => value.toFixed(1);
const text = (x: number, y: number, content: string, kind = '', anchor = 'start') =>
  `<text x="${at(x)}" y="${at(y)}" text-anchor="${anchor}" class="${kind}">${escape(content)}</text>`;
const line = (x1: number, y1: number, x2: number, y2: number, kind: string) =>
  `<line x1="${at(x1)}" y1="${at(y1)}" x2="${at(x2)}" y2="${at(y2)}" class="${kind}"/>`;
const cut = (label: string, length = 19) =>
  label.length > length ? `${label.slice(0, length - 1)}…` : label;
const svg = (wide: number, height: number, name: string, content: string) =>
  `<svg viewBox="0 0 ${wide} ${Math.ceil(height)}" role="group" aria-label="${escape(name)}">${content}</svg>`;

/** Round numbers from at most `min` to at least `max`. */
function ticksOf(min: number, max: number, wanted = 4): number[] {
  const rough = (max - min || Math.abs(max) || 1) / wanted;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = power * ([1, 2, 5].find((factor) => factor * power >= rough) ?? 10);
  const first = Math.floor(min / step + 1e-9);
  const last = Math.max(first + 1, Math.ceil(max / step - 1e-9));
  return Array.from({ length: last - first + 1 }, (_item, index) => (first + index) * step);
}
function scale(ticks: readonly number[], from: number, to: number): (value: number) => number {
  const [low = 0, high = 1] = [ticks[0], ticks.at(-1)];
  return (value) => from + ((value - low) / (high - low)) * (to - from);
}

/** A bar with round corners at its end, and square ones at the baseline. */
const barRight = (
  x: number,
  y: number,
  width: number,
  height: number,
  kind: string,
  attr: string,
) => {
  const r = Math.min(4, width);
  return `<path d="M${at(x)} ${at(y)}h${at(width - r)}q${r} 0 ${r} ${r}v${at(height - 2 * r)}q0 ${r} ${-r} ${r}h${at(r - width)}z" class="${kind}" ${attr}/>`;
};
const barUp = (x: number, base: number, width: number, height: number, kind: string, attr = '') => {
  const r = Math.min(4, height, width / 2);
  return `<path d="M${at(x)} ${at(base)}v${at(r - height)}q0 ${-r} ${r} ${-r}h${at(width - 2 * r)}q${r} 0 ${r} ${r}v${at(height - r)}z" class="${kind}" ${attr}/>`;
};

/** A chart as plain data, so that another program can draw it in its own way. */
export type ChartSpec =
  | {
      readonly type: 'bars';
      readonly rows: readonly ShareRow[];
      /** The share of everyone if all were the same. */
      readonly even?: number;
      /** The end of the scale, when it is not the largest share. */
      readonly to?: number;
      /** The heads of the table: the row, the share, and the detail. */
      readonly head?: readonly string[];
    }
  | {
      readonly type: 'histogram';
      readonly unit: string;
      readonly start: number;
      readonly step: number;
      readonly bins: readonly number[];
      readonly median: number;
      /** Shows shares and not counts, on a scale that ends at this share. */
      readonly shareTo?: number;
    }
  | {
      readonly type: 'spread';
      readonly rows: readonly Spread[];
      /** The ends of the scale, when they are not those of the rows. */
      readonly from?: number;
      readonly to?: number;
    }
  | ({
      readonly type: 'lines';
      readonly series: readonly Series[];
      readonly points: readonly string[];
      /** The values are shares from 0 to 1. */
      readonly percent?: boolean;
    } & LineOptions)
  | {
      readonly type: 'stacked';
      readonly series: readonly { readonly name: string; readonly counts: readonly number[] }[];
      readonly columns: readonly string[];
      readonly axis: string;
    }
  | {
      readonly type: 'pairs';
      readonly names: readonly [string, string];
      readonly rows: readonly { readonly label: string; readonly a: number; readonly b: number }[];
      /** The end of the scale, when it is not the largest share. */
      readonly to?: number;
    }
  | {
      readonly type: 'grid';
      readonly columns: readonly string[];
      readonly rows: readonly {
        readonly label: string;
        readonly cells: readonly { readonly share: number; readonly detail: string }[];
      }[];
    }
  | {
      readonly type: 'table';
      readonly head: readonly string[];
      readonly rows: readonly (readonly string[])[];
    };

/** Draws a chart for a place of this width, in pixels. A table has no picture. */
export function drawChart(name: string, spec: ChartSpec, width = USUAL_WIDTH): Chart {
  switch (spec.type) {
    case 'bars':
      return shareBars(name, width, spec.rows, spec);
    case 'histogram':
      return histogram(name, width, spec);
    case 'spread':
      return spreads(name, width, spec);
    case 'lines':
      return lines(name, width, spec.series, spec.points, {
        ...spec,
        write: spec.percent === true ? percent : format,
      });
    case 'stacked':
      return stackedShares(name, width, spec.series, spec.columns, spec.axis);
    case 'pairs':
      return pairs(name, width, spec);
    case 'grid':
      return heatmap(name, width, spec.columns, spec.rows);
    case 'table':
      return { svg: null, table: { head: spec.head, rows: spec.rows } };
  }
}

type SpecOf<Type extends ChartSpec['type']> = Extract<ChartSpec, { readonly type: Type }>;

export interface ShareRow {
  readonly label: string;
  readonly share: number;
  /** The range that the real share is in, for a sample. */
  readonly range?: readonly [low: number, high: number];
  readonly detail: string;
}

/** Shares as bars, each with its range, and a line for what would be even. */
function shareBars(
  name: string,
  wide: number,
  rows: readonly ShareRow[],
  { even, to, head = ['', 'Share', ''] }: Pick<SpecOf<'bars'>, 'even' | 'to' | 'head'>,
): Chart {
  const ranged = rows.some(({ range }) => range);
  const max = Math.max(
    ...rows.map(({ share, range }) => range?.[1] ?? share),
    even ?? 0,
    to ?? 0,
    0.01,
  );
  const ticks = ticksOf(0, Math.min(1, max));
  const x = scale(ticks, LABEL, wide - 52);
  const height = rows.length * ROW + 8;
  const top = even === undefined ? 0 : 18;
  const marks = rows.map(({ label, share, range, detail }, index) => {
    const y = top + index * ROW + 7;
    const tipText = `${label}: ${percent(share)}. ${detail}`;
    const whisker = range
      ? line(x(range[0]), y + 9, x(range[1]), y + 9, 'range') +
        line(x(range[0]), y + 5, x(range[0]), y + 13, 'range') +
        line(x(range[1]), y + 5, x(range[1]), y + 13, 'range')
      : '';
    return (
      text(LABEL - 10, y + 13, cut(label), 'label', 'end') +
      (share > 0 ? barRight(x(0), y, x(share) - x(0), 18, 'fill-1', '') : '') +
      whisker +
      text(x(range?.[1] ?? share) + 8, y + 13, percent(share), 'value') +
      `<rect x="0" y="${y - 7}" width="${wide}" height="${ROW}" class="hit" ${tip(tipText)}/>`
    );
  });
  return {
    svg: svg(
      wide,
      top + height + 18,
      name,
      ticks
        .map(
          (tick) =>
            line(x(tick), top, x(tick), top + height, tick === 0 ? 'axis' : 'grid') +
            text(x(tick), top + height + 14, percent(tick), 'tick', 'middle'),
        )
        .join('') +
        marks.join('') +
        (even === undefined
          ? ''
          : line(x(even), 14, x(even), top + height, 'reference') +
            text(x(even), 10, `Even ${percent(even)}`, 'tick', 'middle')),
    ),
    table: {
      head: ranged ? [head[0] ?? '', head[1] ?? '', 'Range (95%)', head[2] ?? ''] : head,
      rows: rows.map(({ label, share, range, detail }) => [
        label,
        percent(share),
        ...(ranged ? [range ? `${percent(range[0])} to ${percent(range[1])}` : '–'] : []),
        detail,
      ]),
    },
  };
}

/** How often each size happens. `marks` are named lines, such as the median. */
function histogram(
  name: string,
  wide: number,
  { unit, start, step, bins, median, shareTo }: SpecOf<'histogram'>,
): Chart {
  const total = bins.reduce((sum, count) => sum + count, 0);
  // The scale counts matches, also when it shows shares.
  const ticks =
    shareTo === undefined
      ? ticksOf(0, Math.max(...bins), 3)
      : ticksOf(0, Math.min(1, shareTo), 3).map((share) => share * Math.max(total, 1));
  const write = (count: number) =>
    shareTo === undefined ? format(count) : percent(count / Math.max(total, 1));
  const [top, base] = [22, 172];
  const y = scale(ticks, base, top);
  const slot = (wide - 60) / bins.length;
  const width = Math.min(24, slot - 2);
  const nameOf = (bar: number) =>
    step === 1 && Number.isInteger(start)
      ? format(start + bar)
      : `${format(start + bar * step)} to ${format(start + (bar + 1) * step)}`;
  const every = Math.ceil(bins.length / 8);
  const single = step === 1 && Number.isInteger(start);
  // Bars of whole numbers stand over their number, and the others between their borders.
  const xOf = (value: number) => 48 + ((value - start) / step + (single ? 0.5 : 0)) * slot;
  return {
    svg: svg(
      wide,
      212,
      name,
      ticks
        .map(
          (tick) =>
            line(48, y(tick), wide - 12, y(tick), tick === 0 ? 'axis' : 'grid') +
            text(40, y(tick) + 4, write(tick), 'tick', 'end'),
        )
        .join('') +
        bins
          .map((count, bar) => {
            const x = 48 + bar * slot;
            const label =
              bar % every === 0
                ? text(
                    single ? x + slot / 2 : x,
                    base + 16,
                    format(start + bar * step),
                    'tick',
                    'middle',
                  )
                : '';
            const tipText = `${nameOf(bar)} ${unit}: ${format(count)} (${percent(total ? count / total : 0)})`;
            return (
              (count > 0
                ? barUp(x + (slot - width) / 2, base, width, base - y(count), 'fill-1')
                : '') +
              label +
              `<rect x="${at(x)}" y="${top}" width="${at(slot)}" height="${base - top}" class="hit" ${tip(tipText)}/>`
            );
          })
          .join('') +
        line(xOf(median), 16, xOf(median), base, 'reference') +
        text(xOf(median), 11, `Median ${format(median)}`, 'tick', 'middle') +
        text((48 + wide) / 2, 206, unit, 'tick', 'middle'),
    ),
    table: {
      head: [unit, 'How often', 'Share'],
      rows: bins.map((count, bar) => [
        nameOf(bar),
        format(count),
        percent(total ? count / total : 0),
      ]),
    },
  };
}

export interface Spread {
  readonly label: string;
  readonly mean: number;
  readonly min: number;
  readonly p5: number;
  readonly p25: number;
  readonly median: number;
  readonly p75: number;
  readonly p95: number;
  readonly max: number;
}

/** Where the numbers of each group are: most of them, the middle half, and the median. */
function spreads(name: string, wide: number, { rows, from, to }: SpecOf<'spread'>): Chart {
  const ticks = ticksOf(
    from ?? Math.min(...rows.map(({ p5 }) => p5)),
    to ?? Math.max(...rows.map(({ p95 }) => p95)),
  );
  const x = scale(ticks, LABEL, wide - 24);
  const height = rows.length * ROW + 8;
  return {
    svg: svg(
      wide,
      height + 18,
      name,
      ticks
        .map(
          (tick) =>
            line(x(tick), 0, x(tick), height, 'grid') +
            text(x(tick), height + 14, format(tick), 'tick', 'middle'),
        )
        .join('') +
        rows
          .map((row, index) => {
            const middle = index * ROW + 21;
            const width = Math.max(2, x(row.p75) - x(row.p25));
            const tipText = `${row.label}: median ${format(row.median)}, average ${format(row.mean)}. Half of all are from ${format(row.p25)} to ${format(row.p75)}, and 90% from ${format(row.p5)} to ${format(row.p95)}.`;
            return (
              text(LABEL - 10, middle + 4, cut(row.label), 'label', 'end') +
              line(x(row.p5), middle, x(row.p95), middle, 'thin-1') +
              `<rect x="${at(x(row.p25))}" y="${middle - 8}" width="${at(width)}" height="16" rx="4" class="soft-1"/>` +
              `<circle cx="${at(x(row.median))}" cy="${middle}" r="5" class="dot-1"/>` +
              `<rect x="0" y="${middle - 17}" width="${wide}" height="${ROW}" class="hit" ${tip(tipText)}/>`
            );
          })
          .join(''),
    ),
    table: {
      head: ['', 'Average', 'Lowest', '5%', '25%', 'Median', '75%', '95%', 'Highest'],
      rows: rows.map((r) => [
        r.label,
        ...[r.mean, r.min, r.p5, r.p25, r.median, r.p75, r.p95, r.max].map(format),
      ]),
    },
  };
}

export interface Series {
  readonly name: string;
  readonly values: readonly (number | null)[];
  /** The borders of a soft band around the line. */
  readonly band?: readonly [low: readonly (number | null)[], high: readonly (number | null)[]];
}

interface LineOptions {
  readonly from?: number;
  readonly to?: number;
  readonly reference?: { readonly name: string; readonly value: number };
  /** How many matches each point comes from, for the hover and the table. */
  readonly matches?: readonly (number | null)[];
  /** What the points are. */
  readonly axis: string;
}

/** Lines over the course of something. One hover shows every line at that point. */
function lines(
  name: string,
  wide: number,
  series: readonly Series[],
  points: readonly string[],
  {
    write,
    from,
    to,
    reference,
    matches,
    axis,
  }: LineOptions & { readonly write: (value: number) => string },
): Chart {
  const known = series
    .flatMap(({ values, band }) => [...values, ...(band?.[0] ?? []), ...(band?.[1] ?? [])])
    .filter((value) => value !== null);
  if (reference) known.push(reference.value);
  const ticks = ticksOf(from ?? Math.min(...known), to ?? Math.max(...known));
  const [top, base] = [16, 180];
  const y = scale(ticks, base, top);
  const slot = (wide - 72) / Math.max(1, points.length - 1);
  const x = (point: number) => 52 + point * slot;
  const path = (values: readonly (number | null)[]) => {
    let pen = 'M';
    return values
      .map((value, point) => {
        if (value === null) {
          pen = 'M';
          return '';
        }
        const part = `${pen}${at(x(point))} ${at(y(value))}`;
        pen = 'L';
        return part;
      })
      .join('');
  };
  const area = ([low, high]: NonNullable<Series['band']>) => {
    const both = points.flatMap((_name, point) => {
      const [a, b] = [low[point], high[point]];
      return typeof a === 'number' && typeof b === 'number' ? [{ point, a, b }] : [];
    });
    const upper = both.map(({ point, b }) => `${at(x(point))} ${at(y(b))}`);
    const lower = both.reverse().map(({ point, a }) => `${at(x(point))} ${at(y(a))}`);
    return both.length > 1 ? `M${[...upper, ...lower].join('L')}z` : '';
  };
  const every = Math.ceil(points.length / 6);
  return {
    svg: svg(
      wide,
      218,
      name,
      ticks
        .map(
          (tick) =>
            line(52, y(tick), wide - 20, y(tick), tick === ticks[0] ? 'axis' : 'grid') +
            text(44, y(tick) + 4, write(tick), 'tick', 'end'),
        )
        .join('') +
        points
          .map((label, point) =>
            point % every === 0 ? text(x(point), base + 16, label, 'tick', 'middle') : '',
          )
          .join('') +
        text((52 + wide - 20) / 2, 212, axis, 'tick', 'middle') +
        series
          .map(({ band }, index) =>
            band ? `<path d="${area(band)}" class="band-${index + 1}"/>` : '',
          )
          .join('') +
        (reference
          ? line(52, y(reference.value), wide - 20, y(reference.value), 'reference') +
            text(
              wide - 20,
              y(reference.value) - 6,
              `${reference.name} ${write(reference.value)}`,
              'tick',
              'end',
            )
          : '') +
        series
          .map(({ values }, index) => `<path d="${path(values)}" class="line-${index + 1}"/>`)
          .join('') +
        points
          .map((label, point) => {
            const values = series.map(({ name: own, values: all }) => {
              const value = all[point];
              return `${own}: ${value === null || value === undefined ? 'no value' : write(value)}`;
            });
            const dots = series
              .map(({ values: all }, index) => {
                const value = all[point];
                return typeof value === 'number'
                  ? `<circle cx="${at(x(point))}" cy="${at(y(value))}" r="4" class="dot-${index + 1}"/>`
                  : '';
              })
              .join('');
            return `<g class="point">${line(x(point), top, x(point), base, 'cross')}${dots}<rect x="${at(x(point) - slot / 2)}" y="${top}" width="${at(slot)}" height="${base - top}" class="hit" ${tip(`${label}. ${values.join(', ')}${typeof matches?.[point] === 'number' ? `, from ${format(matches[point])} matches` : ''}`)}/></g>`;
          })
          .join(''),
    ),
    legend:
      series.length > 1
        ? series.map(({ name: own }, index) => ({ name: own, color: index + 1 }))
        : [],
    table: {
      head: [axis, ...series.map(({ name: own }) => own), ...(matches ? ['Matches'] : [])],
      rows: points.map((label, point) => [
        label,
        ...series.map(({ values }) => {
          const value = values[point];
          return value === null || value === undefined ? '–' : write(value);
        }),
        ...(matches ? [format(matches[point])] : []),
      ]),
    },
  };
}

/** What each part of something is made of. The columns all have the same height. */
function stackedShares(
  name: string,
  wide: number,
  series: readonly { readonly name: string; readonly counts: readonly number[] }[],
  columns: readonly string[],
  axis: string,
): Chart {
  const [top, base] = [8, 172];
  const slot = (wide - 60) / columns.length;
  const width = Math.min(40, slot - 8);
  const totals = columns.map((_name, column) =>
    series.reduce((sum, { counts }) => sum + (counts[column] ?? 0), 0),
  );
  const shareOf = (counts: readonly number[], column: number) =>
    totals[column] ? (counts[column] ?? 0) / totals[column] : 0;
  return {
    svg: svg(
      wide,
      210,
      name,
      [0, 0.5, 1]
        .map((tick) => {
          const y = base - tick * (base - top);
          return (
            line(48, y, wide - 12, y, tick === 0 ? 'axis' : 'grid') +
            text(40, y + 4, percent(tick), 'tick', 'end')
          );
        })
        .join('') +
        columns
          .map((label, column) => {
            const x = 48 + column * slot + (slot - width) / 2;
            let y = base;
            return (
              series
                .map(({ name: own, counts }, index) => {
                  const share = shareOf(counts, column);
                  const height = share * (base - top);
                  y -= height;
                  // The gap between two parts is part of the lower one.
                  return height < 0.5
                    ? ''
                    : `<rect x="${at(x)}" y="${at(y)}" width="${at(width)}" height="${at(Math.max(0.5, height - 2))}" class="fill-${index + 1} part" ${tip(`${label}: ${own} ${percent(share)} (${format(counts[column] ?? 0)})`)}/>`;
                })
                .join('') + text(x + width / 2, base + 16, label, 'tick', 'middle')
            );
          })
          .join('') +
        text((48 + wide) / 2, 204, axis, 'tick', 'middle'),
    ),
    legend: series.map(({ name: own }, index) => ({ name: own, color: index + 1 })),
    table: {
      head: [axis, ...series.map(({ name: own }) => own)],
      rows: columns.map((label, column) => [
        label,
        ...series.map(({ counts }) => percent(shareOf(counts, column))),
      ]),
    },
  };
}

/** Two shares of the same thing, joined by a line. */
function pairs(
  name: string,
  wide: number,
  { names: [first, second], rows, to = 0 }: SpecOf<'pairs'>,
): Chart {
  const ticks = ticksOf(0, Math.max(0.01, to, ...rows.flatMap(({ a, b }) => [a, b])));
  const x = scale(ticks, LABEL, wide - 24);
  const height = rows.length * ROW + 8;
  return {
    svg: svg(
      wide,
      height + 18,
      name,
      ticks
        .map(
          (tick) =>
            line(x(tick), 0, x(tick), height, tick === 0 ? 'axis' : 'grid') +
            text(x(tick), height + 14, percent(tick), 'tick', 'middle'),
        )
        .join('') +
        rows
          .map(({ label, a, b }, index) => {
            const y = index * ROW + 21;
            return (
              text(LABEL - 10, y + 4, cut(label), 'label', 'end') +
              line(x(a), y, x(b), y, 'join') +
              `<circle cx="${at(x(b))}" cy="${y}" r="5" class="dot-2"/><circle cx="${at(x(a))}" cy="${y}" r="5" class="dot-1"/>` +
              `<rect x="0" y="${y - 17}" width="${wide}" height="${ROW}" class="hit" ${tip(`${label}. ${first}: ${percent(a)}, ${second}: ${percent(b)}`)}/>`
            );
          })
          .join(''),
    ),
    legend: [
      { name: first, color: 1 },
      { name: second, color: 2 },
    ],
    table: {
      head: ['', first, second],
      rows: rows.map(({ label, a, b }) => [label, percent(a), percent(b)]),
    },
  };
}

/** A grid of shares, darker where the share is higher. */
function heatmap(
  name: string,
  wide: number,
  columns: readonly string[],
  rows: readonly {
    readonly label: string;
    readonly cells: readonly { readonly share: number; readonly detail: string }[];
  }[],
): Chart {
  const slot = Math.min(104, (wide - LABEL - 12) / columns.length);
  const size = 40;
  return {
    svg: svg(
      wide,
      rows.length * size + 26,
      name,
      columns
        .map((label, column) =>
          text(LABEL + (column + 0.5) * slot, 14, cut(label, 12), 'tick', 'middle'),
        )
        .join('') +
        rows
          .map(({ label, cells }, row) => {
            const y = 22 + row * size;
            return (
              text(LABEL - 10, y + 23, cut(label), 'label', 'end') +
              cells
                .map(({ share, detail }, column) => {
                  const step = Math.min(6, Math.floor(share * 7));
                  return (
                    `<rect x="${at(LABEL + column * slot)}" y="${y}" width="${at(slot - 2)}" height="${size - 2}" rx="4" class="heat-${step} part" ${tip(`${label}, ${columns[column] ?? ''}: ${percent(share)}. ${detail}`)}/>` +
                    text(
                      LABEL + (column + 0.5) * slot - 1,
                      y + 23,
                      percent(share),
                      `on-heat-${step}`,
                      'middle',
                    )
                  );
                })
                .join('')
            );
          })
          .join(''),
    ),
    table: {
      head: ['', ...columns],
      rows: rows.map(({ label, cells }) => [label, ...cells.map(({ share }) => percent(share))]),
    },
  };
}
