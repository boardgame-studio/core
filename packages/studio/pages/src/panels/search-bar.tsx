import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { Select } from '../select.js';
import { ToolButton } from '../tool-button.js';
import { getPlayerName } from './players.js';
import { SearchField } from './search-field.js';
import { isSearching, nextHit, NO_SEARCH, typesOf, type Search } from './search.js';
import type { TimelineEntry } from './timeline.js';
import { TypeChoice } from './type-choice.js';
import type { TypeColors } from './type-colors.js';

/** Looks for moves by a text, a player and types. The log and the timeline have the same search. */
export function SearchBar({
  settings,
  match,
  entries,
  hits,
  search,
  colors,
  onSearch,
  onColor,
  onShow,
}: {
  settings: MatchSettings;
  match: MatchReport;
  entries: readonly TimelineEntry[];
  hits: ReadonlySet<number>;
  search: Search;
  colors: TypeColors;
  onSearch: (search: Search) => void;
  onColor: (type: string, color: string | null) => void;
  /** Goes to a move. Only a replay can do that. */
  onShow: ((revision: number) => void) | null;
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
      <SearchField
        entries={entries}
        types={search.types}
        names={Object.fromEntries(
          match.saved.players.map((id) => [id, getPlayerName(settings, match, id)]),
        )}
        text={search.text}
        onChange={(text) => {
          onSearch({ ...search, text });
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
      <TypeChoice
        {...{ entries, colors, onColor }}
        types={typesOf(entries)}
        chosen={search.types}
        onChange={(types) => {
          onSearch({ ...search, types });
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
    </div>
  );
}
