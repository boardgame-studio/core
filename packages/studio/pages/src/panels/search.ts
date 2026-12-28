import { useState } from 'react';
import type { MatchReport } from '@boardgame-studio/studio-protocol';
import type { TimelineEntry } from './timeline.js';

/** What the designer looks for in the log, in the timeline and in the drawer. */
export interface Search {
  readonly text: string;
  /** The ID of a player, or nothing for all. */
  readonly player: string;
  /** The type of a command or an event, or nothing for all. */
  readonly type: string;
}

export const NO_SEARCH: Search = { text: '', player: '', type: '' };

export const isSearching = ({ text, player, type }: Search): boolean =>
  text.trim() !== '' || player !== '' || type !== '';

/** The names in the address of a page. */
const NAMES = { text: 'find', player: 'player', type: 'type' } as const;

/** Reads a search from the query of an address. */
export function parseSearch(query: string): Search {
  const params = new URLSearchParams(query);
  const read = (key: keyof Search) => params.get(NAMES[key]) ?? '';
  return { text: read('text'), player: read('player'), type: read('type') };
}

/** The query with a search in it. What else it has stays. */
export function writeSearch(query: string, search: Search): string {
  const params = new URLSearchParams(query);
  for (const key of ['text', 'player', 'type'] as const) {
    if (search[key].trim() === '') params.delete(NAMES[key]);
    else params.set(NAMES[key], search[key]);
  }
  return params.size === 0 ? '' : `?${params.toString()}`;
}

/** Leaves out a player or a type that the match does not have, as an address can have any. */
export function fitSearch(
  search: Search,
  players: readonly string[],
  entries: readonly TimelineEntry[],
): Search {
  const player = players.includes(search.player) ? search.player : '';
  const type = search.type !== '' && typesOf(entries).includes(search.type) ? search.type : '';
  return player === search.player && type === search.type ? search : { ...search, player, type };
}

/**
 * The search in a match. Another match starts without one. `match` is an object that stays the same.
 * With `isInAddress`, the page is only for this match, and its address keeps the search.
 */
export function useSearch(
  match: object | null,
  isInAddress = false,
): [Search, (search: Search) => void] {
  const [kept, setKept] = useState(() => ({
    match,
    search:
      isInAddress && typeof location !== 'undefined' ? parseSearch(location.search) : NO_SEARCH,
  }));
  return [
    kept.match === match ? kept.search : NO_SEARCH,
    (search) => {
      setKept({ match, search });
      if (!isInAddress) return;
      const { pathname, search: query, hash } = location;
      history.replaceState(history.state, '', pathname + writeSearch(query, search) + hash);
    },
  ];
}

/** The type of a command or an event, or `null` when the game writes them in another way. */
export function typeOf(value: unknown): string | null {
  if (typeof value !== 'object' || value === null || !('type' in value)) return null;
  return typeof value.type === 'string' ? value.type : null;
}

/** All types of commands and events of a match, in the order of the alphabet. */
export function typesOf(entries: readonly TimelineEntry[]): string[] {
  const types = entries.flatMap(({ command, events }) =>
    [command, ...events.map(({ value }) => value)].flatMap((value) => typeOf(value) ?? []),
  );
  return [...new Set(types)].sort((a, b) => a.localeCompare(b));
}

/**
 * The revisions that fit all of the search. The text can be in the command, in an event, or in the words
 * of the log. With a type, only the commands and events of that type count for the text.
 */
export function findRevisions(
  entries: readonly TimelineEntry[],
  log: MatchReport['log'],
  { text, player, type }: Search,
): ReadonlySet<number> {
  const wanted = text.trim().toLowerCase();
  const words = new Map(log.map(({ revision, lines }) => [revision, lines.join('\n')]));
  const fits = ({ revision, player: mover, title, command, events }: TimelineEntry): boolean => {
    if (player !== '' && mover !== player) return false;
    const values = [command, ...events.map(({ value }) => value)].filter(
      (value) => value !== null && (type === '' || typeOf(value) === type),
    );
    if (type !== '' && values.length === 0) return false;
    if (wanted === '') return true;
    const texts = values.map((value) => JSON.stringify(value));
    if (type === '') texts.push(words.get(revision) ?? '', ...(command === null ? [title] : []));
    return texts.some((one) => one.toLowerCase().includes(wanted));
  };
  return new Set(entries.filter(fits).map(({ revision }) => revision));
}

/** The next place with a hit after `from`, or before it. */
export function nextHit(
  hits: ReadonlySet<number>,
  from: number,
  way: 'back' | 'on',
): number | undefined {
  const sorted = [...hits].sort((a, b) => a - b);
  return way === 'on'
    ? sorted.find((revision) => revision > from)
    : sorted.findLast((revision) => revision < from);
}
