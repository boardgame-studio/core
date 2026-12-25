import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getPlayerName } from './players.js';
import { createTimeline, type TimelineEvent } from './timeline.js';

/** Lists all commands and events. The newest is at the top. */
export function TimelinePanel({
  settings,
  match,
  onShow,
}: {
  settings: MatchSettings;
  match: MatchReport;
  /** Shows the match at a revision. Only a recorded match can do that. */
  onShow: ((revision: number) => void) | null;
}) {
  const entries = createTimeline(match);
  const getName = (id: string) => getPlayerName(settings, match, id);
  if (entries.length === 0) return <p className="hint">Nobody has moved yet.</p>;
  return (
    <ol className="timeline" aria-label="Timeline">
      {entries.map(({ revision, player, title, events, isUndone }) => (
        <li
          key={revision}
          className={isUndone ? 'undone' : undefined}
          aria-current={revision === match.revision ? 'step' : undefined}
        >
          <p>
            {onShow ? (
              <button
                type="button"
                aria-label={`Show revision ${revision}`}
                onClick={() => {
                  onShow(revision);
                }}
              >
                {revision}
              </button>
            ) : (
              <span className="revision">{revision}</span>
            )}{' '}
            {player !== null && <b>{getName(player)}</b>} <code>{title}</code>{' '}
            {isUndone && <span className="badge">undone</span>}
          </p>
          {events.length > 0 && (
            <ul>
              {events.map((event, index) => (
                <li key={index}>
                  <code>{event.json}</code> <Sight event={event} getName={getName} />
                </li>
              ))}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Marks an event that not everybody can see completely. */
function Sight({
  event: { all, partly },
  getName,
}: {
  event: TimelineEvent;
  getName: (id: string) => string;
}) {
  if (all === null) return null;
  const isSecret = all.length === 0 && partly.length === 0;
  return (
    <span className="badge">
      {isSecret && 'Nobody sees it'}
      {all.length > 0 && `Only for ${all.map(getName).join(', ')}`}
      {all.length > 0 && partly.length > 0 && '. '}
      {partly.length > 0 && `A part for ${partly.map(getName).join(', ')}`}
    </span>
  );
}
