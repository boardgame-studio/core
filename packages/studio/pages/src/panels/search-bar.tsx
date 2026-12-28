import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ReactNode } from 'react';
import { Select } from '../select.js';
import { ToolButton } from '../tool-button.js';
import { getPlayerName } from './players.js';
import { isSearching, nextHit, NO_SEARCH, typesOf, type Search } from './search.js';
import type { TimelineEntry } from './timeline.js';

/** Looks for moves by a text, a player and a type. The log and the timeline have the same search. */
export function SearchBar({
  settings,
  match,
  entries,
  hits,
  search,
  onSearch,
  onShow,
  children,
}: {
  settings: MatchSettings;
  match: MatchReport;
  entries: readonly TimelineEntry[];
  hits: ReadonlySet<number>;
  search: Search;
  onSearch: (search: Search) => void;
  /** Goes to a move. Only a replay can do that. */
  onShow: ((revision: number) => void) | null;
  /** What stays over the list too. */
  children?: ReactNode;
}) {
  const isOn = isSearching(search);
  const jump = (way: 'back' | 'on') => {
    const revision = nextHit(hits, match.revision, way);
    return {
      disabled: revision === undefined,
      onClick: () => {
        if (revision !== undefined) onShow?.(revision);
      },
    };
  };
  return (
    <div className="search-bar" role="search">
      <input
        type="search"
        aria-label="Search the moves"
        placeholder="Search events, cards, words…"
        value={search.text}
        onChange={({ target }) => {
          onSearch({ ...search, text: target.value });
        }}
      />
      <Select
        label="Player"
        value={search.player}
        options={[
          { value: '', label: 'All players' },
          ...match.saved.players.map((id) => ({
            value: id,
            label: getPlayerName(settings, match, id),
          })),
        ]}
        onChange={(player) => {
          onSearch({ ...search, player });
        }}
      />
      <Select
        label="Type"
        value={search.type}
        options={[
          { value: '', label: 'All types' },
          ...typesOf(entries).map((type) => ({ value: type, label: type })),
        ]}
        onChange={(type) => {
          onSearch({ ...search, type });
        }}
      />
      {isOn && (
        <div className="found">
          <p role="status">
            {hits.size === 0 ? 'Nothing found' : `${hits.size} of ${entries.length} moves`}
          </p>
          {onShow && (
            <>
              <ToolButton icon={ChevronUp} name="Hit before" isCollapsed {...jump('back')} />
              <ToolButton icon={ChevronDown} name="Hit after" isCollapsed {...jump('on')} />
            </>
          )}
          <button
            type="button"
            onClick={() => {
              onSearch(NO_SEARCH);
            }}
          >
            Clear
          </button>
        </div>
      )}
      {children}
    </div>
  );
}
