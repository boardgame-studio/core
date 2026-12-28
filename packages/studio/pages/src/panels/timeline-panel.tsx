import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { Check, Copy } from 'lucide-react';
import { memo, useRef, useState, type MouseEvent } from 'react';
import { styleOf, type EventColors } from './event-colors.js';
import { PlayerName, usePlayers } from './player-name.js';
import { getPlayerName } from './players.js';
import { Marked, Readable } from './readable.js';
import { isSearching, typeOf, type Search } from './search.js';
import type { TimelineEntry, TimelineEvent } from './timeline.js';
import { useCurrentInView, useEndInView } from './use-current-in-view.js';

/**
 * Lists the commands and events that the search finds. The newest is at the bottom. In a replay, a click
 * on a move opens it, and moves can be selected to give them a color.
 */
export function TimelinePanel({
  settings,
  match,
  entries,
  hits,
  search,
  colors,
  selected,
  onSelect,
  onShow,
}: {
  settings: MatchSettings;
  match: MatchReport;
  entries: readonly TimelineEntry[];
  hits: ReadonlySet<number>;
  search: Search;
  colors: EventColors;
  /** The moves that get the next color. */
  selected: ReadonlySet<number>;
  onSelect: (revisions: ReadonlySet<number>) => void;
  /** Shows the match at a revision. Only a recorded match can do that. */
  onShow: ((revision: number) => void) | null;
}) {
  const list = useRef<HTMLOListElement>(null);
  useCurrentInView(list, onShow ? match.revision : null);
  /** Where a selection with the shift key starts. */
  const start = useRef<number | null>(null);
  const shown = isSearching(search)
    ? entries.filter(({ revision }) => hits.has(revision))
    : entries;
  useEndInView(list, onShow ? null : shown.at(-1)?.revision);
  if (entries.length === 0) return <p className="hint">Nobody has moved yet.</p>;
  const names = Object.fromEntries(
    match.saved.players.map((id) => [id, getPlayerName(settings, match, id)]),
  );
  const select = (revision: number, isRange: boolean) => {
    const next = new Set(selected);
    const isOn = !selected.has(revision);
    const from = isRange ? (start.current ?? revision) : revision;
    const [low, high] = [Math.min(from, revision), Math.max(from, revision)];
    for (const { revision: at } of shown) {
      if (at < low || at > high) continue;
      if (isOn) next.add(at);
      else next.delete(at);
    }
    start.current = revision;
    onSelect(next);
  };
  const click = ({ target, shiftKey }: MouseEvent) => {
    if (!(target instanceof Element)) return;
    const revision = Number(target.closest('[data-revision]')?.getAttribute('data-revision'));
    if (!onShow || !revision) return;
    if (target instanceof HTMLInputElement) {
      select(revision, shiftKey);
      return;
    }
    const button = target.closest('button, label');
    // The other buttons in a move have their own work, and selecting text is not a click.
    if (button ? button.matches('.revision') : getSelection()?.isCollapsed !== false) {
      onShow(revision);
    }
  };
  const wanted = search.text.trim().toLowerCase();
  /** What the search found in the log, as the entry does not say it. */
  const wordsAt = new Map(
    match.log.flatMap(({ revision, lines }) => {
      const found = lines.filter((line) => wanted !== '' && line.toLowerCase().includes(wanted));
      return found.length === 0 ? [] : [[revision, found.join(' ')] as const];
    }),
  );
  return (
    <ol
      ref={list}
      className={onShow ? 'timeline opens' : 'timeline'}
      aria-label="Timeline"
      onClick={click}
    >
      {shown.map((entry) => (
        <Entry
          key={entry.revision}
          entry={entry}
          names={names}
          search={search}
          words={wordsAt.get(entry.revision)}
          isCurrent={entry.revision === match.revision}
          canOpen={onShow !== null}
          color={colors.get(entry.revision)}
          isSelected={selected.has(entry.revision)}
        />
      ))}
    </ol>
  );
}

interface EntryProps {
  entry: TimelineEntry;
  names: Readonly<Record<string, string>>;
  search: Search;
  words: string | undefined;
  isCurrent: boolean;
  canOpen: boolean;
  color: string | undefined;
  isSelected: boolean;
}

/** An entry of the history never changes, except that an undo can take it back. */
const Entry = memo(
  function Entry({
    entry,
    names,
    search: { text, type },
    words,
    isCurrent,
    canOpen,
    color,
    isSelected,
  }: EntryProps) {
    const { revision, player, title, command, events, isUndone } = entry;
    const mover = usePlayers()(player);
    const isOther = (value: unknown) => type !== '' && typeOf(value) !== type;
    return (
      <li
        className={isUndone ? 'undone' : undefined}
        data-revision={revision}
        style={styleOf(mover?.color, color)}
        aria-current={isCurrent ? 'step' : undefined}
      >
        <div className="move">
          {canOpen ? (
            <>
              {/* The list listens to the clicks, for all of its moves. */}
              <label className="select-move" title="Select, or a range with Shift">
                <input
                  type="checkbox"
                  aria-label={`Select move ${revision}`}
                  checked={isSelected}
                  readOnly
                />
              </label>
              <button type="button" className="revision" aria-label={`Show revision ${revision}`}>
                {revision}
              </button>
            </>
          ) : (
            <span className="revision">{revision}</span>
          )}
          <div className={command !== null && isOther(command) ? 'other' : undefined}>
            {player !== null && <PlayerName id={player} />}{' '}
            {command === null ? (
              <Marked text={title} wanted={text} />
            ) : (
              <Readable value={command} wanted={text} />
            )}{' '}
            {isUndone && <span className="badge">undone</span>}
          </div>
          <CopyJson entry={entry} />
        </div>
        {words !== undefined && (
          <p className="hint words">
            In the log: <Marked text={words} wanted={text} />
          </p>
        )}
        {events.length > 0 && (
          <ul>
            {events.map((event, index) => (
              <li key={index} className={isOther(event.value) ? 'other' : undefined}>
                <Readable value={event.value} wanted={text} /> <Sight event={event} names={names} />
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  },
  (before, after) =>
    before.isCurrent === after.isCurrent &&
    before.search === after.search &&
    before.words === after.words &&
    before.entry.revision === after.entry.revision &&
    before.entry.isUndone === after.entry.isUndone &&
    before.canOpen === after.canOpen &&
    before.color === after.color &&
    before.isSelected === after.isSelected &&
    JSON.stringify(before.names) === JSON.stringify(after.names),
);

function CopyJson({ entry: { revision, command, events } }: { entry: TimelineEntry }) {
  const [isCopied, setCopied] = useState(false);
  const Icon = isCopied ? Check : Copy;
  const name = isCopied ? 'Copied' : `Copy move ${revision} as JSON`;
  return (
    <button
      type="button"
      className="copy"
      aria-label={name}
      title={name}
      onClick={() => {
        const value = { command, events: events.map((event) => event.value) };
        void navigator.clipboard.writeText(JSON.stringify(value, null, 2)).then(
          () => {
            setCopied(true);
          },
          () => undefined,
        );
      }}
      onBlur={() => {
        setCopied(false);
      }}
    >
      <Icon aria-hidden size={14} />
    </button>
  );
}

/** Marks an event that not everybody can see completely. */
function Sight({
  event: { all, partly },
  names,
}: {
  event: TimelineEvent;
  names: Readonly<Record<string, string>>;
}) {
  if (all === null) return null;
  const isSecret = all.length === 0 && partly.length === 0;
  const list = (ids: readonly string[]) => ids.map((id) => names[id] ?? id).join(', ');
  return (
    <span className="badge">
      {isSecret && 'Nobody sees it'}
      {all.length > 0 && `Only for ${list(all)}`}
      {all.length > 0 && partly.length > 0 && '. '}
      {partly.length > 0 && `A part for ${list(partly)}`}
    </span>
  );
}
