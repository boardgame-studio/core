import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { DeleteButton } from './delete-button.js';
import type { KeptMatch } from './use-matches.js';

/** Matches in files, with one thing to do with each. */
export function MatchList({
  matches,
  bots,
  action,
  onOpen,
  onDelete,
}: {
  matches: readonly KeptMatch[];
  bots: GameInfo['bots'];
  /** What the button of a match does, such as `Watch`. */
  action: string;
  onOpen: (match: KeptMatch) => void;
  onDelete: (match: KeptMatch) => void;
}) {
  return (
    <ul>
      {matches.map((match) => {
        const { kind, version, name, savedAt, winners } = match;
        const time = <time dateTime={savedAt}>{new Date(savedAt).toLocaleString()}</time>;
        return (
          <li key={`${kind}/${version}/${name}`}>
            <span className="name">
              {kind === 'save' ? name : time}{' '}
              <span className={winners ? 'state over' : 'state'}>
                {winners ? 'Finished' : 'In progress'}
              </span>
              <span className="when">{describe(match, bots)}</span>
              {kind === 'save' && <span className="when">Saved {time}</span>}
            </span>
            <button
              type="button"
              aria-label={`${action} ${name}`}
              onClick={() => {
                onOpen(match);
              }}
            >
              {action}
            </button>
            <DeleteButton
              name={name}
              onDelete={() => {
                onDelete(match);
              }}
            />
          </li>
        );
      })}
    </ul>
  );
}

function describe({ version, seats, moves, winners }: KeptMatch, bots: GameInfo['bots']): string {
  const players = seats.map(({ name, bot }) => {
    if (bot === null) return name;
    return `${name} (${bots.find(({ id }) => id === bot)?.name ?? bot})`;
  });
  const parts = [`Version ${version}`, ...players, `${moves} ${moves === 1 ? 'move' : 'moves'}`];
  if (winners === null) return parts.join(', ');
  const end = winners.length === 0 ? 'No winner' : `Won by ${winners.join(' and ')}`;
  return `${parts.join(', ')}. ${end}`;
}
