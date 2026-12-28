import { describe, expect, it } from 'vitest';
import {
  findRevisions,
  fitSearch,
  nextHit,
  NO_SEARCH,
  parseSearch,
  typesOf,
  writeSearch,
} from '../src/panels/search.js';
import type { TimelineEntry } from '../src/panels/timeline.js';

const entry = (revision: number, player: string | null, command: unknown, ...events: unknown[]) =>
  ({
    ...{ revision, player, command, isUndone: false },
    title: command === null ? 'Time is over: round' : '',
    events: events.map((value) => ({ value, all: null, partly: [] })),
  }) satisfies TimelineEntry;
const entries = [
  entry(3, null, null, { type: 'ENDED' }),
  entry(2, 'b', { type: 'PLAY', card: 'Medic' }, { type: 'PLAYED', card: 'Medic' }),
  entry(1, 'a', { type: 'PLAY', card: 'Sniper' }, { type: 'PLAYED', card: 'Sniper' }, 'odd'),
];
const log = [{ revision: 1, player: 'a', lines: ['Ana plays the best card.'] }];
const find = (search: Partial<typeof NO_SEARCH>) =>
  [...findRevisions(entries, log, { ...NO_SEARCH, ...search })].sort();

describe('the search in a match', () => {
  it('finds a text in commands, events, titles and the log, in any case', () => {
    expect(find({ text: ' sniper ' })).toEqual([1]);
    expect(find({ text: 'played' })).toEqual([1, 2]);
    expect(find({ text: 'time is' })).toEqual([3]);
    expect(find({ text: 'best card' })).toEqual([1]);
    expect(find({ text: 'nothing' })).toEqual([]);
  });

  it('fits all of the text, the player and one of the types', () => {
    expect(find({})).toEqual([1, 2, 3]);
    expect(find({ player: 'b' })).toEqual([2]);
    expect(find({ types: ['ENDED'] })).toEqual([3]);
    expect(find({ types: ['PLAYED'], text: 'medic' })).toEqual([2]);
    expect(find({ types: ['ENDED', 'PLAY'] })).toEqual([1, 2, 3]);
    expect(find({ types: ['ENDED', 'PLAY'], text: 'medic' })).toEqual([2]);
    expect(find({ types: ['PLAYED'], text: 'medic', player: 'a' })).toEqual([]);
    expect(find({ types: ['PLAYED'], text: 'best card' })).toEqual([]);
  });

  it('lists the types once', () => {
    expect(typesOf(entries)).toEqual(['ENDED', 'PLAY', 'PLAYED']);
  });

  it('has a place in the address of a page, beside what else is there', () => {
    const search = { text: 'a & b', player: 'b', types: ['PLAY', 'ENDED'] };
    const query = writeSearch('?from=replays', search);
    expect(new URLSearchParams(query).get('from')).toBe('replays');
    expect(parseSearch(query)).toEqual(search);
    expect(writeSearch(query, NO_SEARCH)).toBe('?from=replays');
    expect(writeSearch('?find=x', NO_SEARCH)).toBe('');
    // An address can have what the match does not.
    expect(fitSearch(search, ['a', 'b'], entries)).toBe(search);
    expect(fitSearch({ text: 'x', player: 'z', types: ['NO'] }, ['a'], entries)).toEqual({
      ...NO_SEARCH,
      text: 'x',
    });
  });

  it('goes from hit to hit', () => {
    const hits = new Set([10, 2, 5]);
    expect(nextHit(hits, 5, 'on')).toBe(10);
    expect(nextHit(hits, 5, 'back')).toBe(2);
    expect(nextHit(hits, 10, 'on')).toBeUndefined();
  });
});
