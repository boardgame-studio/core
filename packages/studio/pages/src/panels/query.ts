import type { TimelineEntry } from './timeline.js';

/** A part of a search such as `company: "longshot"` or `price: >20`. */
export interface Term {
  /** The name of a field, or the end of a path, such as `use.company`. */
  readonly field: string;
  readonly compare: '' | '>' | '<' | '>=' | '<=';
  /** Nothing means that the field only has to be there. */
  readonly value: string;
  /** A text in quotes must be the whole value. */
  readonly isExact: boolean;
}
export interface Query {
  readonly terms: readonly Term[];
  /** What is left of the text, which can be anywhere. */
  readonly words: string;
}

const TERM =
  /(?<=^|[\s{,])(?:"([^"]+)"|([A-Za-z_][\w.-]*)):\s*(>=|<=|>|<|)\s*(?:"([^"]*)"?|([^\s",{}]+))?/g;

/** Reads the text of a search. A name that no command and no event has is only a word. */
export function parseQuery(text: string, isField: (name: string) => boolean = () => true): Query {
  const terms: Term[] = [];
  const rest = text.replace(
    TERM,
    (
      whole,
      quoted: string | undefined,
      plain: string | undefined,
      compare: Term['compare'],
      exact: string | undefined,
      value: string | undefined,
    ) => {
      const field = quoted ?? plain ?? '';
      if (!isField(field)) return whole;
      terms.push({ field, compare, value: exact ?? value ?? '', isExact: exact !== undefined });
      return ' ';
    },
  );
  const words =
    terms.length === 0
      ? rest.trim()
      : rest.replace(/^[\s{},]+|[\s{},]+$/g, '').replace(/\s+/g, ' ');
  return { terms, words };
}

/** Each field inside a value, at any depth, with the names that lead to it. */
function* fieldsIn(value: unknown, path = ''): Generator<readonly [path: string, value: unknown]> {
  if (typeof value !== 'object' || value === null) return;
  if (Array.isArray(value)) {
    for (const item of value as unknown[]) yield* fieldsIn(item, path);
    return;
  }
  for (const [key, inner] of Object.entries(value)) {
    const at = path === '' ? key : `${path}.${key}`;
    yield [at, inner];
    yield* fieldsIn(inner, at);
  }
}
/** The simple values inside a value. The names of an object count too, such as the IDs of players. */
function* valuesIn(value: unknown): Generator<string | number | boolean | null> {
  if (typeof value !== 'object' || value === null) {
    yield value as string | number | boolean | null;
    return;
  }
  for (const [key, inner] of Object.entries(value)) {
    if (!Array.isArray(value)) yield key;
    yield* valuesIn(inner);
  }
}

const isNamed = (path: string, field: string): boolean => {
  const [whole, name] = [path.toLowerCase(), field.toLowerCase()];
  return whole === name || whole.endsWith(`.${name}`);
};
function fitsTerm(value: unknown, { field, compare, value: text, isExact }: Term): boolean {
  const wanted = text.toLowerCase();
  const fits = (own: string | number | boolean | null): boolean => {
    if (compare !== '') {
      const limit = Number(text);
      if (typeof own !== 'number' || text === '' || Number.isNaN(limit)) return false;
      if (compare === '>') return own > limit;
      if (compare === '<') return own < limit;
      return compare === '>=' ? own >= limit : own <= limit;
    }
    const at = String(own).toLowerCase();
    return typeof own === 'string' && !isExact ? at.includes(wanted) : at === wanted;
  };
  for (const [path, inner] of fieldsIn(value)) {
    if (!isNamed(path, field)) continue;
    if (wanted === '') return true;
    for (const own of valuesIn(inner)) if (fits(own)) return true;
  }
  return false;
}
/** Whether one command or event has all of it. */
export const fitsTerms = (value: unknown, terms: readonly Term[]): boolean =>
  terms.every((term) => fitsTerm(value, term));

/** What to mark in the results. A number would also be in other numbers. */
export const marksOf = ({ terms, words }: Query): readonly string[] =>
  [words, ...terms.map(({ value }) => value)].filter(
    (text, index) => text !== '' && (index === 0 || Number.isNaN(Number(text))),
  );

const isOfType = (value: unknown, types: readonly string[]) =>
  types.length === 0 ||
  (typeof value === 'object' &&
    value !== null &&
    'type' in value &&
    types.includes(String(value.type)));
const valuesOf = ({ command, events }: TimelineEntry): unknown[] =>
  [command, ...events.map(({ value }) => value)].filter((value) => value !== null);

/** Says whether a name is that of a field in this match. */
export function createFieldCheck(entries: readonly TimelineEntry[]): (name: string) => boolean {
  const names = new Set<string>();
  for (const entry of entries) {
    for (const value of valuesOf(entry)) {
      for (const [path] of fieldsIn(value)) {
        const parts = path.toLowerCase().split('.');
        for (let from = 0; from < parts.length; from++) names.add(parts.slice(from).join('.'));
      }
    }
  }
  return (name) => names.has(name.toLowerCase());
}

export interface Suggestion {
  /** What comes into the text. */
  readonly text: string;
  /** More about it, such as the name of a player. */
  readonly hint: string;
  /** In how many moves it is. */
  readonly count: number;
  /** A name still needs its value, so the suggestions go on. */
  readonly goesOn: boolean;
}
const MOST = 8;
const quote = (value: string | number | boolean | null) =>
  typeof value === 'string' ? `"${value}"` : String(value);

/**
 * How the last word of a text can go on: a field, a type, or a value that this match really has. Only the
 * commands and events that fit the types and the other terms count, so each term makes the next ones
 * fewer. `from` is where the last word begins.
 */
export function suggest(
  entries: readonly TimelineEntry[],
  text: string,
  types: readonly string[],
  names: Readonly<Record<string, string>> = {},
): { readonly from: number; readonly all: readonly Suggestion[] } {
  const isField = createFieldCheck(entries);
  const nothing = { from: text.length, all: [] };
  const open = /(?<=^|[\s{,])(?:"([^"]+)"|([A-Za-z_][\w.-]*)):\s*(?:"([^"]*)|([^\s"<>=]*))$/.exec(
    text,
  );
  const field = open?.[1] ?? open?.[2];
  const word = /(?<=^|[\s{,])[\w.-]*$/.exec(text);
  const isValue = open !== null && field !== undefined && isField(field);
  if (!isValue && !word) return nothing;
  const from = isValue ? open.index : (word?.index ?? 0);
  const part = (isValue ? (open[3] ?? open[4] ?? '') : (word?.[0] ?? '')).toLowerCase();
  const { terms } = parseQuery(text.slice(0, from), isField);

  const found = new Map<string, Suggestion>();
  for (const entry of entries) {
    const here = new Map<string, Omit<Suggestion, 'count'>>();
    const addValue = (name: string, value: string | number | boolean | null) => {
      const hint = typeof value === 'string' ? (names[value] ?? '') : '';
      if (!`${String(value)} ${hint}`.toLowerCase().includes(part)) return;
      const own = `${name}: ${quote(value)}`;
      here.set(own, { text: own, hint, goesOn: false });
    };
    for (const value of valuesOf(entry)) {
      if (!isOfType(value, types) || !fitsTerms(value, terms)) continue;
      for (const [path, inner] of fieldsIn(value)) {
        const name = path.slice(path.lastIndexOf('.') + 1);
        if (isValue) {
          if (!isNamed(path, field)) continue;
          for (const own of valuesIn(inner)) addValue(field, own);
          continue;
        }
        // The names of players and the like are values, and not fields that somebody looks for.
        if (name.toLowerCase().includes(part) && !(name in names)) {
          here.set(`${name}:`, { text: `${name}: `, hint: '', goesOn: true });
        }
        if (part.length > 1 && typeof inner === 'string') addValue(name, inner);
      }
    }
    for (const [key, own] of here) {
      found.set(key, { ...own, count: (found.get(key)?.count ?? 0) + 1 });
    }
  }
  /** First what begins with the word, then the values, and then what is there more often. */
  const rank = ({ text: own, goesOn }: Suggestion) =>
    part !== '' && own.toLowerCase().startsWith(part) ? 0 : goesOn && !isValue ? 2 : 1;
  const all = [...found.values()].sort(
    (a, b) => rank(a) - rank(b) || b.count - a.count || a.text.localeCompare(b.text),
  );
  // A whole value is already there.
  if (isValue && all.length === 1 && all[0]?.text === text.slice(from)) return nothing;
  return { from, all: all.slice(0, MOST) };
}
