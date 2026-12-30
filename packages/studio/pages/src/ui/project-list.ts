/** What the list of projects needs to know of one, to filter and sort it. */
export interface ListedProject {
  readonly name: string;
  readonly description: string | null;
  readonly tags: readonly string[];
  readonly players: { readonly min: number; readonly max: number } | null;
  /** Where the project is, in the words of the page, such as `Released`. */
  readonly status: string;
  /** When something last happened to it, in milliseconds, or `null`. */
  readonly changedAt: number | null;
}

export const SORTS = ['newest', 'name', 'players'] as const;
export type Sort = (typeof SORTS)[number];

/** What the designer chose above the list. An empty text means all. */
export interface ListChoice {
  readonly view: 'board' | 'list';
  readonly search: string;
  /** How many people want to play, as a text. */
  readonly players: string;
  readonly tag: string;
  readonly status: string;
  readonly sort: Sort;
}

export const DEFAULT_CHOICE: ListChoice = {
  view: 'board',
  search: '',
  players: '',
  tag: '',
  status: '',
  sort: 'newest',
};

export const isFiltered = ({ search, players, tag, status }: ListChoice): boolean =>
  [search.trim(), players, tag, status].some((part) => part !== '');

/** Lowercase and without accents, so that "tablic" finds "Tablić". */
const simplify = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Mark}/gu, '')
    .toLowerCase();

/** The projects that fit the choice, in its order. Those without what it sorts by come last. */
export function arrange<Project>(
  projects: readonly Project[],
  describe: (project: Project) => ListedProject,
  { search, players, tag, status, sort }: ListChoice,
): Project[] {
  const words = simplify(search).split(/\s+/).filter(Boolean);
  const count = Number(players);
  return projects
    .map((project) => ({ project, listed: describe(project) }))
    .filter(({ listed }) => {
      const text = simplify([listed.name, listed.description ?? '', ...listed.tags].join(' '));
      return (
        words.every((word) => text.includes(word)) &&
        (players === '' ||
          (listed.players !== null &&
            listed.players.min <= count &&
            count <= listed.players.max)) &&
        (tag === '' || listed.tags.includes(tag)) &&
        (status === '' || listed.status === status)
      );
    })
    .sort(({ listed: a }, { listed: b }) => {
      const byName = a.name.localeCompare(b.name);
      if (sort === 'newest') return (b.changedAt ?? 0) - (a.changedAt ?? 0) || byName;
      if (sort === 'players') {
        const [first, second] = [a.players, b.players];
        if (first === null || second === null) {
          return Number(first === null) - Number(second === null) || byName;
        }
        return first.min - second.min || first.max - second.max || byName;
      }
      return byName;
    })
    .map(({ project }) => project);
}

/** Reads a choice that was kept. What makes no sense is as at first. */
export function readListChoice(json: string | null): ListChoice {
  let kept: Partial<Record<keyof ListChoice, unknown>>;
  try {
    kept = (JSON.parse(json ?? '{}') ?? {}) as typeof kept;
  } catch {
    kept = {};
  }
  return {
    ...DEFAULT_CHOICE,
    view: kept.view === 'list' ? 'list' : 'board',
    sort: SORTS.find((sort) => sort === kept.sort) ?? DEFAULT_CHOICE.sort,
  };
}

/** `2 to 4 players`, or `null` when nobody knows yet. */
export function playersText(players: ListedProject['players']): string | null {
  if (players === null) return null;
  const { min, max } = players;
  if (min !== max) return `${min} to ${max} players`;
  return max === 1 ? '1 player' : `${max} players`;
}
