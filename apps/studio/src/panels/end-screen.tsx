import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useEffect, useRef } from 'react';
import { getPlayerName } from './players.js';

type Result = NonNullable<MatchReport['result']>;

/** Says who won, in one sentence. */
function describeWinners(winners: readonly string[]): string {
  if (winners.length === 0) return 'Nobody wins';
  if (winners.length === 1) return `${winners[0] ?? ''} wins`;
  return `${winners.slice(0, -1).join(', ')} and ${winners.at(-1) ?? ''} share the win`;
}

/** The places from best to worst. Players without a ranking follow the winners. */
function getRanking({ winners, ranking }: Result, players: readonly string[]): string[][] {
  if (ranking) return ranking.map((group) => [...group]);
  const others = players.filter((id) => !winners.includes(id));
  return [[...winners], others].filter((group) => group.length > 0);
}

/** Shows that the match is over, who won, and what comes next. The board stays behind it. */
export function EndScreen({
  settings,
  match,
  onNewMatch,
  onReplay,
  onClose,
}: {
  settings: MatchSettings;
  match: MatchReport;
  onNewMatch: () => void;
  onReplay: () => void;
  /** Shows the board without this screen. */
  onClose: () => void;
}) {
  const result = match.result;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  if (!result) return null;
  const getName = (id: string) => getPlayerName(settings, match, id);
  const { lesson } = match;
  const { scores } = result;
  const ranking = getRanking(result, match.saved.players);
  return (
    <div className="end-screen" role="dialog" aria-modal="false" aria-labelledby="end-title">
      <div className="card">
        <p className="hint">
          {lesson ? 'The end of the tutorial' : `Match over after ${match.revision} moves`}
        </p>
        <h2 id="end-title" ref={heading} tabIndex={-1}>
          {lesson?.title ?? describeWinners(result.winners.map(getName))}
        </h2>
        {lesson && <p>{lesson.text}</p>}
        <table>
          <thead>
            <tr>
              <th scope="col">Place</th>
              <th scope="col">Player</th>
              {scores && <th scope="col">Score</th>}
            </tr>
          </thead>
          <tbody>
            {ranking.flatMap((group, index) =>
              group.map((id) => (
                <tr key={id} className={result.winners.includes(id) ? 'winner' : undefined}>
                  <td>{index + 1}</td>
                  <td>
                    {getName(id)}
                    {result.winners.includes(id) && <span className="badge">Winner</span>}
                  </td>
                  {scores && <td>{scores[id] ?? ''}</td>}
                </tr>
              )),
            )}
          </tbody>
        </table>
        <div className="actions">
          <button type="button" onClick={onClose}>
            Show the board
          </button>
          <button type="button" onClick={onReplay}>
            Watch the replay
          </button>
          <button type="button" className="primary" onClick={onNewMatch}>
            New match
          </button>
        </div>
      </div>
    </div>
  );
}
