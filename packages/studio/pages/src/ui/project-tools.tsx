'use client';

import { LayoutGrid, List } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Button } from './button.js';
import { SelectField, TextField } from './field.js';
import {
  DEFAULT_CHOICE,
  isFiltered,
  readListChoice,
  type ListChoice,
  type ListedProject,
  type Sort,
} from './project-list.js';

const KEY = 'bgs:projects';
/** A select cannot have an empty value. */
const ALL = 'all';
export const MOST_PLAYERS = 12;

/**
 * What the designer chose above the list of projects. The browser remembers the view and the order, but
 * no filter, because a project that is hidden the next day looks lost.
 */
export function useListChoice(): [ListChoice, (change: Partial<ListChoice>) => void] {
  // A server cannot read the storage, so the first picture is the same everywhere.
  const kept = useSyncExternalStore(
    listenToNothing,
    () => localStorage.getItem(KEY),
    () => null,
  );
  const [chosen, setChosen] = useState<Partial<ListChoice>>({});
  const choice = { ...readListChoice(kept), ...chosen };
  return [
    choice,
    (part) => {
      const { view, sort } = { ...choice, ...part };
      localStorage.setItem(KEY, JSON.stringify({ view, sort }));
      setChosen({ ...chosen, ...part });
    },
  ];
}

const listenToNothing = () => () => undefined;

/** A filter or the order above a list. */
export interface ListSelect {
  readonly label: string;
  readonly value: string;
  readonly options: readonly { readonly value: string; readonly label: string }[];
  readonly onChange: (value: string) => void;
}

/** A filter, where an empty value means all. */
export const filter = (
  label: string,
  value: string,
  options: ListSelect['options'],
  onChange: (value: string) => void,
): ListSelect => ({
  label,
  value: value === '' ? ALL : value,
  options: [{ value: ALL, label: 'All' }, ...options],
  onChange: (next) => {
    onChange(next === ALL ? '' : next);
  },
});

/** How many people want to play, from 1 to `most`. */
export const countsTo = (most: number) =>
  Array.from({ length: most }, (_, at) => ({ value: `${at + 1}`, label: `${at + 1}` }));

/** The search, the filters, the order and the view above any list of games. */
export function ListTools({
  label,
  search,
  onSearch,
  selects,
  view,
  onView,
  children,
}: {
  /** What the search is for. */
  label: string;
  search: string;
  onSearch: (search: string) => void;
  selects: readonly ListSelect[];
  view: ListChoice['view'];
  onView: (view: ListChoice['view']) => void;
  /** Below it, such as how many were found. */
  children?: ReactNode;
}) {
  return (
    <div role="search" aria-label={label} className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="Search"
          type="search"
          className="grow-3 basis-56"
          value={search}
          onChange={({ target }) => {
            onSearch(target.value);
          }}
        />
        {selects.map(({ label: name, value, options, onChange }) => (
          <SelectField
            key={name}
            label={name}
            className="min-w-0 grow basis-40"
            value={value}
            options={[...options]}
            onValueChange={onChange}
          />
        ))}
        <ToggleGroup.Root
          type="single"
          aria-label="View"
          className="flex rounded-lg border border-edge p-0.5"
          value={view}
          onValueChange={(value) => {
            if (value === 'board' || value === 'list') onView(value);
          }}
        >
          {(
            [
              ['board', 'Board', LayoutGrid],
              ['list', 'List', List],
            ] as const
          ).map(([value, name, Icon]) => (
            <ToggleGroup.Item
              key={value}
              value={value}
              aria-label={name}
              title={name}
              className="grid size-10 place-items-center rounded-md text-quiet hover:text-ink data-[state=on]:bg-make/20 data-[state=on]:text-make-ink"
            >
              <Icon aria-hidden className="size-4.5" />
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </div>
      {children}
    </div>
  );
}

/** The tools above the designer's own projects. */
export function ProjectTools({
  projects,
  shown,
  choice,
  onChange,
  newest,
}: {
  /** All of them, which say what there is to choose from. */
  projects: readonly ListedProject[];
  /** How many fit the choice. */
  shown: number;
  choice: ListChoice;
  onChange: (change: Partial<ListChoice>) => void;
  /** What the order `newest` goes by, such as `Last upload`. */
  newest: string;
}) {
  const same = (texts: readonly string[]) =>
    [...new Set(texts)].sort().map((text) => ({ value: text, label: text }));
  const most = Math.min(
    Math.max(0, ...projects.map(({ players }) => players?.max ?? 0)),
    MOST_PLAYERS,
  );
  const filters = [
    filter('Players', choice.players, countsTo(most), (players) => {
      onChange({ players });
    }),
    filter('Tag', choice.tag, same(projects.flatMap(({ tags }) => tags)), (tag) => {
      onChange({ tag });
    }),
    filter('Status', choice.status, same(projects.map(({ status }) => status)), (status) => {
      onChange({ status });
    }),
  ];
  return (
    <ListTools
      label="Projects"
      search={choice.search}
      onSearch={(search) => {
        onChange({ search });
      }}
      view={choice.view}
      onView={(view) => {
        onChange({ view });
      }}
      selects={[
        // With only "All", there is nothing to choose.
        ...filters.filter(({ options }) => options.length > 1),
        {
          label: 'Sort by',
          value: choice.sort,
          options: [
            { value: 'newest', label: newest },
            { value: 'name', label: 'Name' },
            { value: 'players', label: 'Fewest players' },
          ] satisfies { value: Sort; label: string }[],
          onChange: (sort) => {
            onChange({ sort: sort as Sort });
          },
        },
      ]}
    >
      {isFiltered(choice) && (
        <p role="status" className="flex flex-wrap items-center gap-3 text-sm text-quiet">
          {shown} of {projects.length} projects
          <Button
            size="small"
            look="ghost"
            onClick={() => {
              const { search, players, tag, status } = DEFAULT_CHOICE;
              onChange({ search, players, tag, status });
            }}
          >
            Show all
          </Button>
        </p>
      )}
    </ListTools>
  );
}
