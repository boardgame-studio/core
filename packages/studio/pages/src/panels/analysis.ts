import type { AnalysisRow, MatchAnalysis } from '@boardgame-studio/core-engine';
import {
  describeMetrics,
  fitAnalytics,
  type AnalyticsSettings,
} from '@boardgame-studio/runtime-batch';

/** What the tools know of the numbers of a replay. Without a result and a problem, it is measured. */
export interface AnalysisState {
  readonly result: MatchAnalysis | null;
  readonly problem: string | null;
}

export type AnalysisValue = AnalysisRow['values'][number][number];

export interface AnalysisSection {
  readonly title: string;
  readonly rows: readonly AnalysisRow[];
}

const GAME = 'game.';

/**
 * Orders the numbers of a match as `analytics.json` says, and leaves out what it hides. The titles of
 * its charts are questions about many matches, so only those of its sections are used. `analytics` is
 * the JSON of the file: what an earlier version of the game lacks is left out, and every number shows
 * when the file is damaged.
 */
export function arrangeRows(rows: readonly AnalysisRow[], analytics: unknown): AnalysisSection[] {
  const settings = readSettings(rows, analytics);
  const left = new Map(rows.map((row) => [row.id, row]));
  for (const id of settings?.hide ?? []) left.delete(id);
  const take = (ids: Iterable<string>): AnalysisRow[] =>
    [...ids].flatMap((id) => {
      const row = left.get(id);
      left.delete(id);
      return row ? [row] : [];
    });
  const sections = (settings?.sections ?? []).map(({ title, show }) => ({
    title,
    rows: take(show.map((item) => (typeof item === 'string' ? item : item.metric))),
  }));
  if (settings?.others !== false) {
    const ids = [...left.keys()];
    const own = ids.filter((id) => id.startsWith(GAME));
    sections.unshift({ title: 'Every game', rows: take(ids.filter((id) => !own.includes(id))) });
    const title = sections.some(
      (section) => section.rows.length > 0 && section.title !== 'Every game',
    )
      ? 'More of this game'
      : 'This game';
    sections.push({ title, rows: take(own) });
  }
  return sections.filter((section) => section.rows.length > 0);
}

function readSettings(rows: readonly AnalysisRow[], json: unknown): AnalyticsSettings | null {
  if (json === null || json === undefined) return null;
  const own = rows.filter(({ id }) => id.startsWith(GAME));
  try {
    return fitAnalytics(
      json,
      describeMetrics(
        own.map(({ id, best, ...row }) => ({
          ...row,
          id: id.slice(GAME.length),
          ...(best && { best }),
        })),
      ),
    ).settings;
  } catch {
    return null;
  }
}

/** The seats with the best number. Nobody is ahead when all have the same. */
export function leadersAt({ values, best }: AnalysisRow, revision: number): number[] {
  const numbers = (values[revision] ?? []).map((value) =>
    typeof value === 'number' ? value : null,
  );
  const known = numbers.filter((value) => value !== null);
  if (best === null || known.length < 2 || Math.min(...known) === Math.max(...known)) return [];
  const goal = best === 'highest' ? Math.max(...known) : Math.min(...known);
  return numbers.flatMap((value, seat) => (value === goal ? [seat] : []));
}

/** The smallest and the largest number of a metric, for one scale for all players. */
export function rangeOf({ values }: AnalysisRow): { low: number; high: number } | null {
  let [low, high] = [Infinity, -Infinity];
  for (const value of values.flat()) {
    if (typeof value !== 'number') continue;
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return low > high ? null : { low, high };
}

/**
 * The number of a seat through the match, as an SVG path. A number stays until a move changes it, so
 * the line has steps. `x` is the revision, and `y` goes from 0 at the top to 1.
 */
export function pathOf(row: AnalysisRow, seat: number): string {
  const range = rangeOf(row);
  if (!range) return '';
  const { low, high } = range;
  const heights = row.values.map((seats) => {
    const value = seats[seat];
    if (typeof value !== 'number') return null;
    return high === low ? 0.5 : round(1 - (value - low) / (high - low));
  });
  const parts = heights.map((y, revision) => {
    const before = heights[revision - 1] ?? null;
    if (y === before) return '';
    const until = before === null ? '' : `H${revision}`;
    if (y === null) return until;
    return before === null ? `M${revision} ${y}` : `${until}V${y}`;
  });
  const isToTheEnd = (heights.at(-1) ?? null) !== null;
  return parts.join('') + (isToTheEnd ? `H${heights.length - 1}` : '');
}

const round = (value: number) => Math.round(value * 10_000) / 10_000;

/** The revisions at which the value of a seat becomes another one. */
export function changesOf({ values }: AnalysisRow, seat: number): number[] {
  return values.flatMap((seats, revision) =>
    revision > 0 && seats[seat] !== values[revision - 1]?.[seat] ? [revision] : [],
  );
}

/** How many graphs show when neither the game nor the designer has chosen. */
const FIRST = 3;

/** The metrics that the game wants as a timeline. Without any, the first ones of the game. */
export function defaultGraphs(sections: readonly AnalysisSection[]): string[] {
  const rows = sections.flatMap((section) => section.rows);
  const wanted = rows.filter(({ timeline }) => timeline);
  const own = rows.filter(({ id }) => id.startsWith(GAME));
  const shown = wanted.length > 0 ? wanted : (own.length > 0 ? own : rows).slice(0, FIRST);
  return shown.map(({ id }) => id);
}

export function showValue(value: AnalysisValue | undefined): string {
  if (value === null || value === undefined) return '–';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'number'
    ? value.toLocaleString('en', { maximumFractionDigits: 1 })
    : value;
}
