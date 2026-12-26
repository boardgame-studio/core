import type { MatchNumbers } from '@boardgame-studio/studio-protocol';

type Value = number | boolean | string | null;

/** What each player had in a match: moves, score, and what the game tracks. */
export function NumbersTable({
  numbers: { turns, moves, scores, metrics, problems },
  players,
  isOver,
}: {
  numbers: MatchNumbers;
  /** The name of each seat. */
  players: readonly string[];
  isOver: boolean;
}) {
  const rows: { readonly name: string; readonly values: readonly Value[] }[] = [
    { name: 'Moves', values: moves },
    ...(scores ? [{ name: 'Score', values: scores }] : []),
    ...metrics,
  ];
  const count = moves.length;
  return (
    <>
      <p>
        {turns} {turns === 1 ? 'turn' : 'turns'}
        {isOver ? '' : ' until now'}
      </p>
      <div className="wide">
        <table>
          <thead>
            <tr>
              <td />
              {moves.map((_, seat) => (
                <th key={seat} scope="col">
                  {players[seat] ?? `Player ${seat + 1}`}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ name, values }, index) => (
              <tr key={index}>
                <th scope="row">{name}</th>
                {values.length === count ? (
                  values.map((value, seat) => <td key={seat}>{show(value)}</td>)
                ) : (
                  <td colSpan={count}>
                    {show(values[0] ?? null)} <span className="hint">whole match</span>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {problems.map((problem) => (
        <p key={problem} className="hint">
          {problem}
        </p>
      ))}
    </>
  );
}

function show(value: Value): string {
  if (value === null) return '–';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'number'
    ? value.toLocaleString('en', { maximumFractionDigits: 2 })
    : value;
}
