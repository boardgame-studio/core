import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useLayoutEffect, useRef } from 'react';
import { PlayerName, usePlayers } from './player-name.js';
import { getPlayerName } from './players.js';
import { Marked } from './readable.js';
import { isSearching, type Search } from './search.js';
import { useCurrentInView } from './use-current-in-view.js';

/**
 * Lists the moves in the words of the game, as the viewer may read them. The newest move is at the
 * bottom, and the list follows the match unless the developer has scrolled back. A click on a move
 * shows the replay at that move.
 */
export function LogPanel({
  settings,
  match,
  hits,
  search,
  onOpen,
}: {
  settings: MatchSettings;
  match: MatchReport;
  /** The moves that the search finds. */
  hits: ReadonlySet<number>;
  search: Search;
  /** Shows the match at a revision, in a replay. */
  onOpen: (revision: number) => void;
}) {
  const getPlayer = usePlayers();
  const list = useRef<HTMLOListElement>(null);
  useCurrentInView(list, match.replay ? match.revision : null);
  /** Whether the list showed its end before the last change. */
  const follows = useRef(true);
  const isRunning = match.replay === null;
  const log = isSearching(search)
    ? match.log.filter(({ revision }) => hits.has(revision))
    : match.log;
  const last = log.at(-1)?.revision;

  useLayoutEffect(() => {
    const element = list.current;
    if (element && isRunning && follows.current) element.scrollTop = element.scrollHeight;
  }, [last, isRunning]);

  if (match.log.length === 0) return <p className="hint">Nobody has moved yet.</p>;
  const viewer = getPlayerName(settings, match, match.viewer);
  return (
    <>
      <p className="hint">As {viewer} sees it. Click a move to see the match at that move.</p>
      <ol
        ref={list}
        className="move-log"
        aria-label="Log of moves"
        onScroll={({ currentTarget: { scrollTop, scrollHeight, clientHeight } }) => {
          follows.current = scrollHeight - scrollTop - clientHeight < 24;
        }}
      >
        {log.map(({ revision, player, lines }) => (
          <li
            key={revision}
            style={{ borderLeftColor: getPlayer(player)?.color }}
            aria-current={revision === match.revision ? 'step' : undefined}
          >
            <button
              type="button"
              aria-label={`Show move ${revision}`}
              onClick={() => {
                onOpen(revision);
              }}
            >
              <span className="revision">{revision}</span>
              <span>
                {player !== null && <PlayerName id={player} />}
                {player === null && <b>Time is over</b>}
                {lines.length === 0 ? (
                  <span className="quiet"> made a move that {viewer} cannot see</span>
                ) : (
                  lines.map((line, index) => (
                    <span key={index}>
                      <Marked text={line} wanted={search.text} />
                    </span>
                  ))
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
