/** The 95% range of a share, by Wilson. It stays between 0 and 1, also for few matches. */
export function shareRange(count: number, total: number): [low: number, high: number] {
  if (total === 0) return [0, 1];
  const z = 1.959964;
  const share = count / total;
  const scale = 1 + (z * z) / total;
  const middle = (share + (z * z) / (2 * total)) / scale;
  const spread =
    (z / scale) * Math.sqrt((share * (1 - share)) / total + (z * z) / (4 * total ** 2));
  return [Math.max(0, middle - spread), Math.min(1, middle + spread)];
}

/** A percentile of sorted numbers, between the two nearest ones when it falls between them. */
export function percentile(sorted: readonly number[], share: number): number {
  const at = share * (sorted.length - 1);
  const low = sorted[Math.floor(at)] ?? 0;
  const high = sorted[Math.ceil(at)] ?? low;
  return low + (high - low) * (at - Math.floor(at));
}

export function meanOf(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** The bars of a histogram: bar `i` counts from `start + i * step` up to the next bar. */
export interface Bins {
  readonly start: number;
  readonly step: number;
  readonly count: number;
}

const MAX_BINS = 24;

/** Bins with round borders. Whole numbers never share half a bar. */
export function binsFor(values: readonly number[]): Bins {
  const min = values.reduce((a, b) => Math.min(a, b), Infinity);
  const max = values.reduce((a, b) => Math.max(a, b), -Infinity);
  if (values.length === 0) return { start: 0, step: 1, count: 1 };
  const whole = values.every(Number.isInteger);
  const rough = (max - min) / (MAX_BINS - 1);
  const power = 10 ** Math.floor(Math.log10(rough || 1));
  const nice = [1, 2, 5, 10].map((factor) => factor * power).find((step) => step >= rough);
  const step = whole ? Math.max(1, Math.ceil(nice ?? 1)) : max === min ? 1 : (nice ?? 1);
  const start = Math.floor(min / step) * step;
  return { start, step, count: Math.floor((max - start) / step + 1e-9) + 1 };
}

export interface Distribution {
  readonly count: number;
  readonly mean: number;
  /** The standard deviation of the sample. */
  readonly deviation: number;
  readonly min: number;
  readonly p5: number;
  readonly p25: number;
  readonly median: number;
  readonly p75: number;
  readonly p95: number;
  readonly max: number;
  /** How many numbers are in each bar. */
  readonly bins: number[];
}

/** Returns `null` without numbers. */
export function distributionOf(values: readonly number[], bins: Bins): Distribution | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mean = meanOf(sorted);
  const squares = sorted.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  const counts = Array<number>(bins.count).fill(0);
  for (const value of sorted) {
    const bar = Math.min(bins.count - 1, Math.floor((value - bins.start) / bins.step + 1e-9));
    counts[bar] = (counts[bar] ?? 0) + 1;
  }
  return {
    count: sorted.length,
    mean,
    deviation: sorted.length > 1 ? Math.sqrt(squares / (sorted.length - 1)) : 0,
    min: sorted[0] ?? 0,
    p5: percentile(sorted, 0.05),
    p25: percentile(sorted, 0.25),
    median: percentile(sorted, 0.5),
    p75: percentile(sorted, 0.75),
    p95: percentile(sorted, 0.95),
    max: sorted.at(-1) ?? 0,
    bins: counts,
  };
}
