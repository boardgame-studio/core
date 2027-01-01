import { useState } from 'react';
import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { createFieldCheck, fitsTerms, parseQuery } from './query.js';
import type { TimelineEntry } from './timeline.js';

/** What the designer looks for in the log, in the timeline and in the drawer. */
export interface Search {
  readonly text: string;
  /** The ID of a player, or nothing for all. */
  readonly player: string;
  /** Types of commands and events, of which a move needs one. None is the same as all. */
  readonly types: readonly string[];
}

export const NO_SEARCH: Search = { text: '', player: '', types: [] };

export const isSearching = ({ text, player, types }: Search): boolean =>
  text.trim() !== '' || player !== '' || types.length > 0;

/** The names in the address of a page. */
const NAMES = { text: 'find', player: 'player', types: 'type' } as const;

/** Reads a search from the query of an address. */
export function parseSearch(query: string): Search {
  const params = new URLSearchParams(query);
  return {
    text: params.get(NAMES.text) ?? '',
    player: params.get(NAMES.player) ?? '',
    types: params.getAll(NAMES.types),
  };
}

/** The query with a search in it. What else it has stays. */
export function writeSearch(query: string, search: Search): string {
  const params = new URLSearchParams(query);
  for (const key of ['text', 'player'] as const) {
    if (search[key].trim() === '') params.delete(NAMES[key]);
    else params.set(NAMES[key], search[key]);
  }
  params.delete(NAMES.types);
  for (const type of search.types) params.append(NAMES.types, type);
  return params.size === 0 ? '' : `?${params.toString()}`;
}

/** Leaves out a player and types that the match does not have, as an address can have any. */
export function fitSearch(
  search: Search,
  players: readonly string[],
  entries: readonly TimelineEntry[],
): Search {
  const player = players.includes(search.player) ? search.player : '';
  const types =
    search.types.length === 0
      ? search.types
      : typesOf(entries).filter((type) => search.types.includes(type));
  return player === search.player && types.length === search.types.length
    ? search
    : { ...search, player, types };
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

/** Whether a command or an event has one of the types. Without types, every one fits. */
export function hasType(value: unknown, types: readonly string[]): boolean {
  return types.length === 0 || types.includes(typeOf(value) ?? '');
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
 * of the log. Parts such as `company: "longshot"` must all fit one command or event. With types, only the
 * commands and events of these types count.
 */
export function findRevisions(
  entries: readonly TimelineEntry[],
  log: MatchReport['log'],
  { text, player, types }: Search,
): ReadonlySet<number> {
  const query = parseQuery(text, createFieldCheck(entries));
  const wanted = query.words.toLowerCase();
  const words = new Map(log.map(({ revision, lines }) => [revision, lines.join('\n')]));
  const fits = ({ revision, player: mover, title, command, events }: TimelineEntry): boolean => {
    if (player !== '' && mover !== player) return false;
    const values = [command, ...events.map(({ value }) => value)].filter(
      (value) => value !== null && hasType(value, types) && fitsTerms(value, query.terms),
    );
    if ((types.length > 0 || query.terms.length > 0) && values.length === 0) return false;
    if (wanted === '') return true;
    const texts = values.map((value) => JSON.stringify(value));
    if (types.length === 0)
      texts.push(words.get(revision) ?? '', ...(command === null ? [title] : []));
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
