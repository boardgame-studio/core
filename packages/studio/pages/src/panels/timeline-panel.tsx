import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { Check, Copy } from 'lucide-react';
import { memo, useMemo, useRef, useState, type MouseEvent } from 'react';
import { PlayerName, usePlayers } from './player-name.js';
import { getPlayerName } from './players.js';
import { Marked, Readable } from './readable.js';
import { createFieldCheck, fitsTerms, marksOf, parseQuery, type Query } from './query.js';
import { hasType, isSearching, typeOf, type Search } from './search.js';
import type { TimelineEntry, TimelineEvent } from './timeline.js';
import { styleOf, type MoveColors, type TypeColors } from './type-colors.js';
import { useCurrentInView, useEndInView } from './use-current-in-view.js';

/**
 * Lists the commands and events that the search finds. The newest is at the bottom. In a replay, a click
 * on a move opens it.
 */
export function TimelinePanel({
  settings,
  match,
  entries,
  hits,
  search,
  colors,
  typeColors,
  onShow,
}: {
  settings: MatchSettings;
  match: MatchReport;
  entries: readonly TimelineEntry[];
  hits: ReadonlySet<number>;
  search: Search;
  colors: MoveColors;
  typeColors: TypeColors;
  /** Shows the match at a revision. Only a recorded match can do that. */
  onShow: ((revision: number) => void) | null;
}) {
  const list = useRef<HTMLOListElement>(null);
  useCurrentInView(list, onShow ? match.revision : null);
  const shown = isSearching(search)
    ? entries.filter(({ revision }) => hits.has(revision))
    : entries;
  useEndInView(list, onShow ? null : shown.at(-1)?.revision);
  const query = useMemo(
    () => parseQuery(search.text, createFieldCheck(entries)),
    [search.text, entries],
  );
  if (entries.length === 0) return <p className="hint">Nobody has moved yet.</p>;
  const names = Object.fromEntries(
    match.saved.players.map((id) => [id, getPlayerName(settings, match, id)]),
  );
  const click = ({ target }: MouseEvent) => {
    if (!(target instanceof Element)) return;
    const revision = Number(target.closest('[data-revision]')?.getAttribute('data-revision'));
    if (!onShow || !revision) return;
    const button = target.closest('button');
    // The other buttons in a move have their own work, and selecting text is not a click.
    if (button ? button.matches('.revision') : getSelection()?.isCollapsed !== false) {
      onShow(revision);
    }
  };
  const wanted = query.words.toLowerCase();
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
          query={query}
          words={wordsAt.get(entry.revision)}
          isCurrent={entry.revision === match.revision}
          canOpen={onShow !== null}
          colors={colors.get(entry.revision)}
          typeColors={typeColors}
        />
      ))}
    </ol>
  );
}

interface EntryProps {
  entry: TimelineEntry;
  names: Readonly<Record<string, string>>;
  search: Search;
  /** What the text of the search asks for. */
  query: Query;
  words: string | undefined;
  isCurrent: boolean;
  canOpen: boolean;
  colors: readonly string[] | undefined;
  typeColors: TypeColors;
}

/** An entry of the history never changes, except that an undo can take it back. */
const Entry = memo(
  function Entry({
    entry,
    names,
    search: { types },
    query,
    words,
    isCurrent,
    canOpen,
    colors,
    typeColors,
  }: EntryProps) {
    const { revision, player, title, command, events, isUndone } = entry;
    const mover = usePlayers()(player);
    const isOther = (value: unknown) => !hasType(value, types) || !fitsTerms(value, query.terms);
    const marks = marksOf(query);
    const colorOf = (value: unknown) => typeColors.get(typeOf(value) ?? '');
    return (
      <li
        className={isUndone ? 'undone' : undefined}
        data-revision={revision}
        style={styleOf(mover?.color, colors)}
        aria-current={isCurrent ? 'step' : undefined}
      >
        <div className="move">
          {canOpen ? (
            <button type="button" className="revision" aria-label={`Show revision ${revision}`}>
              {revision}
            </button>
          ) : (
            <span className="revision">{revision}</span>
          )}
          <div className={command !== null && isOther(command) ? 'other' : undefined}>
            {player !== null && <PlayerName id={player} />}{' '}
            {command === null ? (
              <Marked text={title} wanted={marks} />
            ) : (
              <Readable value={command} wanted={marks} color={colorOf(command)} />
            )}{' '}
            {isUndone && <span className="badge">undone</span>}
          </div>
          <CopyJson entry={entry} />
        </div>
        {words !== undefined && (
          <p className="hint words">
            In the log: <Marked text={words} wanted={marks} />
          </p>
        )}
        {events.length > 0 && (
          <ul>
            {events.map((event, index) => (
              <li key={index} className={isOther(event.value) ? 'other' : undefined}>
                <Readable value={event.value} wanted={marks} color={colorOf(event.value)} />{' '}
                <Sight event={event} names={names} />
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
    // A move without a color, before and after, stays as it is while others get one.
    (before.typeColors === after.typeColors || (!before.colors && !after.colors)) &&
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
