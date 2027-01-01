import type { GameInfo, MatchNumbers } from '@boardgame-studio/studio-protocol';
import { ChevronRight, Sparkles } from 'lucide-react';
import { useId, useState } from 'react';
import { useHost } from '../host.js';
import { useSelection, type Selection } from '@boardgame-studio/design-system/selection';
import { DeleteButton } from './delete-button.js';
import { NumbersTable } from './numbers-table.js';
import { SavedBar, SelectSaved } from './select-saved.js';
import { idOf, type KeptMatch } from './use-matches.js';

/** Matches in files, with one thing to do with each. A row opens to show the numbers of its match. */
export function MatchList({
  matches,
  ...rest
}: {
  matches: readonly KeptMatch[];
  bots: GameInfo['bots'];
  /** What the button of a match does, such as `Watch`. */
  action: string;
  onOpen: (match: KeptMatch) => void;
  onDelete: (matches: readonly KeptMatch[]) => void;
  /** Plays the match again to measure it. */
  measure: (match: KeptMatch) => Promise<MatchNumbers>;
}) {
  const selection = useSelection(matches.map(idOf));
  return (
    <>
      <SavedBar
        count={matches.length}
        selection={selection}
        onDelete={(ids) => {
          rest.onDelete(matches.filter((match) => ids.includes(idOf(match))));
        }}
      />
      <ul>
        {matches.map((match) => (
          // A playtest that goes on has other numbers.
          <Row
            key={`${idOf(match)}/${match.savedAt}`}
            match={match}
            selection={selection}
            {...rest}
          />
        ))}
      </ul>
    </>
  );
}

function Row({
  match,
  selection,
  bots,
  action,
  onOpen,
  onDelete,
  measure,
}: Omit<Parameters<typeof MatchList>[0], 'matches'> & { match: KeptMatch; selection: Selection }) {
  const { kind, version, name, savedAt, seats, winners } = match;
  const { askAgent } = useHost();
  const id = useId();
  const [isOpen, setOpen] = useState(false);
  const [numbers, setNumbers] = useState<MatchNumbers | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const time = <time dateTime={savedAt}>{new Date(savedAt).toLocaleString()}</time>;
  const toggle = () => {
    setOpen(!isOpen);
    if (isOpen || numbers) return;
    setProblem(null);
    measure(match).then(setNumbers, (reason: unknown) => {
      setProblem(reason instanceof Error ? reason.message : String(reason));
    });
  };
  return (
    <li>
      <SelectSaved id={idOf(match)} name={name} selection={selection} />
      <button
        type="button"
        className="row"
        aria-expanded={isOpen}
        aria-controls={id}
        onClick={toggle}
      >
        <ChevronRight aria-hidden size={18} />
        <span className="name">
          {kind === 'save' ? name : time}{' '}
          <span className={winners ? 'state over' : 'state'}>
            {winners ? 'Finished' : 'In progress'}
          </span>
          <span className="when">{describe(match, bots)}</span>
          {kind === 'save' && <span className="when">Saved {time}</span>}
        </span>
      </button>
      <button
        type="button"
        aria-label={`${action} ${name}`}
        onClick={() => {
          onOpen(match);
        }}
      >
        {action}
      </button>
      {askAgent && (
        <button
          type="button"
          className="ask"
          aria-label={`Ask AIDA about ${name}`}
          title="Ask AIDA about it"
          onClick={() => {
            askAgent({ kind, version, name });
          }}
        >
          <Sparkles aria-hidden size={16} />
        </button>
      )}
      <DeleteButton
        name={name}
        onDelete={() => {
          onDelete([match]);
        }}
      />
      <div id={id} className="numbers" hidden={!isOpen}>
        {numbers && (
          <NumbersTable
            numbers={numbers}
            players={seats.map((seat) => nameOf(seat, bots))}
            isOver={winners !== null}
          />
        )}
        {problem !== null && <p className="hint">{problem}</p>}
        {!numbers && problem === null && <p className="hint">Playing the match again…</p>}
      </div>
    </li>
  );
}

function nameOf({ name, bot }: KeptMatch['seats'][number], bots: GameInfo['bots']): string {
  return bot === null ? name : `${name} (${bots.find(({ id }) => id === bot)?.name ?? bot})`;
}

function describe({ version, seats, moves, winners }: KeptMatch, bots: GameInfo['bots']): string {
  const players = seats.map((seat) => nameOf(seat, bots));
  const parts = [`Version ${version}`, ...players, `${moves} ${moves === 1 ? 'move' : 'moves'}`];
  if (winners === null) return parts.join(', ');
  const end = winners.length === 0 ? 'No winner' : `Won by ${winners.join(' and ')}`;
  return `${parts.join(', ')}. ${end}`;
}
