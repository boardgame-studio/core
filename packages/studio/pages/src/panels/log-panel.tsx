import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useRef } from 'react';
import { PlayerName, usePlayers } from './player-name.js';
import { getPlayerName } from './players.js';
import { Marked } from './readable.js';
import { marksOf, parseQuery } from './query.js';
import { isSearching, type Search } from './search.js';
import { styleOf, type MoveColors } from './type-colors.js';
import { useCurrentInView, useEndInView } from './use-current-in-view.js';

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
  colors,
  onOpen,
}: {
  settings: MatchSettings;
  match: MatchReport;
  /** The moves that the search finds. */
  hits: ReadonlySet<number>;
  search: Search;
  colors: MoveColors;
  /** Shows the match at a revision, in a replay. */
  onOpen: (revision: number) => void;
}) {
  const getPlayer = usePlayers();
  const list = useRef<HTMLOListElement>(null);
  useCurrentInView(list, match.replay ? match.revision : null);
  const log = isSearching(search)
    ? match.log.filter(({ revision }) => hits.has(revision))
    : match.log;
  useEndInView(list, match.replay ? null : log.at(-1)?.revision);

  if (match.log.length === 0) return <p className="hint">Nobody has moved yet.</p>;
  const viewer = getPlayerName(settings, match, match.viewer);
  return (
    <>
      <p className="hint">As {viewer} sees it. Click a move to see the match at that move.</p>
      <ol ref={list} className="move-log" aria-label="Log of moves">
        {log.map(({ revision, player, lines }) => (
          <li
            key={revision}
            style={styleOf(getPlayer(player)?.color, colors.get(revision))}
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
                      <Marked text={line} wanted={marksOf(parseQuery(search.text))} />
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
