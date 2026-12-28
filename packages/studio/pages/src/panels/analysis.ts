import type { AnalysisRow } from '@boardgame-studio/core-engine';
import {
  describeMetrics,
  parseAnalytics,
  type AnalyticsSettings,
} from '@boardgame-studio/runtime-batch';

export type AnalysisValue = AnalysisRow['values'][number][number];

export interface AnalysisSection {
  readonly title: string;
  readonly rows: readonly AnalysisRow[];
}

const GAME = 'game.';

/**
 * Orders the numbers of a match as `analytics.json` says, and leaves out what it hides. The titles of
 * its charts are questions about many matches, so only those of its sections are used. `analytics` is
 * the JSON of the file: when it does not fit this version of the game, every number shows.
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
    return parseAnalytics(
      json,
      describeMetrics(
        own.map(({ id, best, ...row }) => ({
          ...row,
          id: id.slice(GAME.length),
          ...(best && { best }),
        })),
      ),
    );
  } catch {
    return null;
  }
}

/** The change of a number since the revision before, or `null` when there is none to show. */
export function changeAt({ values }: AnalysisRow, revision: number, seat: number): number | null {
  const now = values[revision]?.[seat];
  const before = values[revision - 1]?.[seat];
  if (typeof now !== 'number' || typeof before !== 'number' || now === before) return null;
  return now - before;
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

/** More points than this are not visible in a line of this size. */
const POINTS = 200;

/** The number of a seat through the match, as points from 0 to 1. The top is 0. */
export function lineOf({ values }: AnalysisRow, seat: number): (readonly [number, number])[] {
  const all = values.flat().filter((value) => typeof value === 'number');
  const low = all.reduce((least, value) => Math.min(least, value), Infinity);
  const high = all.reduce((most, value) => Math.max(most, value), -Infinity);
  const last = values.length - 1;
  const count = Math.min(last, POINTS);
  return Array.from({ length: count + 1 }, (_, point) =>
    count === 0 ? 0 : Math.round((point / count) * last),
  ).flatMap((revision) => {
    const value = values[revision]?.[seat];
    if (typeof value !== 'number') return [];
    const y = high === low ? 0.5 : 1 - (value - low) / (high - low);
    return [[last === 0 ? 0 : revision / last, y] as const];
  });
}

export function showValue(value: AnalysisValue | undefined): string {
  if (value === null || value === undefined) return '–';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'number'
    ? value.toLocaleString('en', { maximumFractionDigits: 1 })
    : value;
}
