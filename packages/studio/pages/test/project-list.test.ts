import { expect, it } from 'vitest';
import {
  arrange,
  DEFAULT_CHOICE,
  playersText,
  readListChoice,
  type ListChoice,
  type ListedProject,
} from '../src/ui/project-list.js';

const PROJECTS: readonly ListedProject[] = [
  {
    name: 'Tablić',
    description: 'Cards on the table',
    tags: ['cards'],
    players: { min: 2, max: 4 },
    status: 'Released',
    changedAt: 10,
  },
  {
    name: 'Oware',
    description: null,
    tags: ['abstract'],
    players: { min: 2, max: 2 },
    status: 'Built',
    changedAt: 30,
  },
  { name: 'Draft', description: null, tags: [], players: null, status: 'New', changedAt: null },
];

const names = (change: Partial<ListChoice>) =>
  arrange(PROJECTS, (project) => project, { ...DEFAULT_CHOICE, ...change }).map(({ name }) => name);

it('sorts, with what nobody knows at the end', () => {
  expect(names({})).toEqual(['Oware', 'Tablić', 'Draft']);
  expect(names({ sort: 'name' })).toEqual(['Draft', 'Oware', 'Tablić']);
  expect(names({ sort: 'players' })).toEqual(['Oware', 'Tablić', 'Draft']);
});

it('filters by words without accents, players, tag and status', () => {
  expect(names({ search: 'TABLIC table' })).toEqual(['Tablić']);
  expect(names({ search: 'abstract' })).toEqual(['Oware']);
  expect(names({ players: '3' })).toEqual(['Tablić']);
  expect(names({ tag: 'cards' })).toEqual(['Tablić']);
  expect(names({ status: 'New' })).toEqual(['Draft']);
  expect(names({ status: 'New', players: '2' })).toEqual([]);
});

it('keeps the view and the order, and reads damaged ones as at first', () => {
  expect(readListChoice('{"view":"list","sort":"name","tag":"cards"}')).toEqual({
    ...DEFAULT_CHOICE,
    view: 'list',
    sort: 'name',
  });
  for (const json of [null, 'null', '{', '{"view":1,"sort":"x"}']) {
    expect(readListChoice(json)).toEqual(DEFAULT_CHOICE);
  }
});

it('says how many can play', () => {
  expect(playersText({ min: 2, max: 4 })).toBe('2 to 4 players');
  expect(playersText({ min: 1, max: 1 })).toBe('1 player');
  expect(playersText(null)).toBeNull();
});
