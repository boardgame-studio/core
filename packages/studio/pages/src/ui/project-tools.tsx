'use client';

import { LayoutGrid, List } from 'lucide-react';
import { ToggleGroup } from 'radix-ui';
import { useState, useSyncExternalStore } from 'react';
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
const MOST_PLAYERS = 12;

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

/** The search, the filters, the order and the view above a list of projects. */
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
  const tags = [...new Set(projects.flatMap((project) => project.tags))].sort();
  const statuses = [...new Set(projects.map(({ status }) => status))].sort();
  const most = Math.min(
    Math.max(0, ...projects.map(({ players }) => players?.max ?? 0)),
    MOST_PLAYERS,
  );
  const select = (
    label: string,
    part: 'players' | 'tag' | 'status',
    options: readonly { value: string; label: string }[],
  ) =>
    options.length > 0 && (
      <SelectField
        label={label}
        className="min-w-36 grow basis-36"
        value={choice[part] === '' ? ALL : choice[part]}
        options={[{ value: ALL, label: 'All' }, ...options]}
        onValueChange={(value) => {
          onChange({ [part]: value === ALL ? '' : value });
        }}
      />
    );
  return (
    <div role="search" aria-label="Projects" className="grid gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <TextField
          label="Search"
          type="search"
          className="grow-3 basis-56"
          value={choice.search}
          onChange={({ target }) => {
            onChange({ search: target.value });
          }}
        />
        {select(
          'Players',
          'players',
          Array.from({ length: most }, (_, at) => ({ value: `${at + 1}`, label: `${at + 1}` })),
        )}
        {select(
          'Tag',
          'tag',
          tags.map((tag) => ({ value: tag, label: tag })),
        )}
        {select(
          'Status',
          'status',
          statuses.map((status) => ({ value: status, label: status })),
        )}
        <SelectField
          label="Sort by"
          className="min-w-36 grow basis-36"
          value={choice.sort}
          options={
            [
              { value: 'newest', label: newest },
              { value: 'name', label: 'Name' },
              { value: 'players', label: 'Fewest players' },
            ] satisfies { value: Sort; label: string }[]
          }
          onValueChange={(value) => {
            onChange({ sort: value as Sort });
          }}
        />
        <ToggleGroup.Root
          type="single"
          aria-label="View"
          className="flex rounded-lg border border-edge p-0.5"
          value={choice.view}
          onValueChange={(value) => {
            if (value === 'board' || value === 'list') onChange({ view: value });
          }}
        >
          {(
            [
              ['board', 'Board', LayoutGrid],
              ['list', 'List', List],
            ] as const
          ).map(([value, label, Icon]) => (
            <ToggleGroup.Item
              key={value}
              value={value}
              aria-label={label}
              title={label}
              className="grid size-10 place-items-center rounded-md text-quiet hover:text-ink data-[state=on]:bg-make/20 data-[state=on]:text-make-ink"
            >
              <Icon aria-hidden className="size-4.5" />
            </ToggleGroup.Item>
          ))}
        </ToggleGroup.Root>
      </div>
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
    </div>
  );
}
