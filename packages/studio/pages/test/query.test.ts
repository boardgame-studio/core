import { describe, expect, it } from 'vitest';
import { parseQuery, suggest } from '../src/panels/query.js';
import { findRevisions, NO_SEARCH } from '../src/panels/search.js';
import type { TimelineEntry } from '../src/panels/timeline.js';

const entry = (revision: number, command: unknown, ...events: unknown[]): TimelineEntry => ({
  ...{ revision, player: 'player-1', title: '', command, isUndone: false },
  events: events.map((value) => ({ value, all: null, partly: [] })),
});
const entries = [
  entry(
    1,
    { type: 'BUY', company: 'longshot' },
    { type: 'BOUGHT', company: 'longshot', price: 8, by: 'player-1' },
  ),
  entry(
    2,
    { type: 'BUY', company: 'prism' },
    { type: 'BOUGHT', company: 'prism', price: 30, by: 'player-2' },
    { type: 'RANG', moves: [{ company: 'longshot', after: 11 }], bills: { 'player-2': 6 } },
  ),
  entry(3, { type: 'SAY', text: 'longshot is a fund' }),
];
const find = (text: string, types: string[] = []) =>
  [...findRevisions(entries, [], { ...NO_SEARCH, text, types })].sort();

describe('a search for fields', () => {
  it('finds a value of a field at any depth, with quotes or without', () => {
    for (const text of ['company: "longshot"', 'company:longshot', '"company":"longshot"']) {
      expect(find(text)).toEqual([1, 2]);
    }
    expect(find('company: long')).toEqual([1, 2]);
    expect(find('company: "long"')).toEqual([]);
    expect(find('moves.company: longshot')).toEqual([2]);
    expect(find('bills: player-2')).toEqual([2]);
    expect(find('longshot')).toEqual([1, 2, 3]);
  });
  it('compares numbers', () => {
    expect(find('price: 8')).toEqual([1]);
    expect(find('price: >8')).toEqual([2]);
    expect(find('price:>=8')).toEqual([1, 2]);
    expect(find('price: <8')).toEqual([]);
  });
  it('wants all of it in one command or event, also with a type', () => {
    expect(find('company: longshot price: >1')).toEqual([1]);
    expect(find('type: RANG company: longshot')).toEqual([2]);
    expect(find('company: longshot', ['RANG'])).toEqual([2]);
    expect(find('price:')).toEqual([1, 2]);
  });
  it('takes a name that no field has as words', () => {
    const isField = (name: string) => name === 'company';
    expect(parseQuery('Time is over: round', isField)).toEqual({
      terms: [],
      words: 'Time is over: round',
    });
    expect(parseQuery('best company: prism card', isField)).toMatchObject({ words: 'best card' });
  });
});

describe('the suggestions', () => {
  const texts = (text: string, types: string[] = []) =>
    suggest(entries, text, types, { 'player-1': 'Ana', 'player-2': 'Boris' }).all.map(
      ({ text: own }) => own,
    );
  it('begin with the fields of the match, and then with their values', () => {
    expect(texts('')).toContain('company: ');
    expect(texts('comp')).toEqual(['company: ']);
    expect(texts('company: ')).toEqual(['company: "longshot"', 'company: "prism"']);
    expect(texts('company: "lo')).toEqual(['company: "longshot"']);
    expect(texts('company: "longshot"')).toEqual([]);
  });
  it('find a value and a type without the name of the field', () => {
    expect(texts('longs')).toContain('company: "longshot"');
    expect(texts('ran')).toContain('type: "RANG"');
  });
  it('know the players by their names', () => {
    expect(texts('by: bor')).toEqual(['by: "player-2"']);
  });
  it('come only from what the types and the rest of the text find', () => {
    expect(texts('', ['RANG'])).not.toContain('price: ');
    expect(texts('', ['RANG'])).toContain('moves: ');
    expect(texts('price: >8 company: ')).toEqual(['company: "prism"']);
  });
  it('say in how many moves they are, and where the last word begins', () => {
    const { from, all } = suggest(entries, 'price: >1 comp', []);
    expect(from).toBe(10);
    expect(all).toEqual([{ text: 'company: ', hint: '', count: 2, goesOn: true }]);
  });
});
