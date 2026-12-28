import type { AnalysisRow, MatchAnalysis } from '@boardgame-studio/core-engine';
import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { Crown } from 'lucide-react';
import { Fragment, useEffect, useMemo } from 'react';
import { arrangeRows, changeAt, leadersAt, lineOf, showValue } from './analysis.js';
import { getPlayerName } from './players.js';

/** What the tools know of the numbers of a replay. Without a result and a problem, it is measured. */
export interface AnalysisState {
  readonly result: MatchAnalysis | null;
  readonly problem: string | null;
}

/** The numbers of the game at the move on the screen. They are measured when the panel first opens. */
export function AnalysisPanel({
  settings,
  match,
  analysis,
  analytics,
  onAnalyze,
  onShow,
}: {
  settings: MatchSettings;
  match: MatchReport;
  /** `null` until someone asks. */
  analysis: AnalysisState | null;
  /** The JSON of `analytics.json`, or nothing. */
  analytics: unknown;
  onAnalyze: () => void;
  onShow: (revision: number) => void;
}) {
  const isNew = analysis === null;
  useEffect(() => {
    if (isNew) onAnalyze();
  }, [isNew, onAnalyze]);
  const result = analysis?.result ?? null;
  const sections = useMemo(
    () => (result ? arrangeRows(result.rows, analytics) : []),
    [result, analytics],
  );
  const problem = analysis?.problem ?? null;
  if (problem !== null) {
    return (
      <div role="alert" className="problem">
        <p>The match could not be measured: {problem}</p>
        <button type="button" onClick={onAnalyze}>
          Try again
        </button>
      </div>
    );
  }
  if (!result) return <Shapes />;
  const { players } = match.saved;
  const names = players.map((id) => getPlayerName(settings, match, id));
  return (
    <div className="analysis">
      {result.problem !== null && (
        <p role="alert" className="problem">
          The metrics of the game could not be loaded: {result.problem}
        </p>
      )}
      {sections.map(({ title, rows }) => (
        <section key={title} aria-label={title}>
          <h2>{title}</h2>
          <div className="wide">
            <table>
              <thead>
                <tr>
                  <td />
                  {names.map((name, seat) => (
                    <th key={seat} scope="col">
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <Row key={row.id} {...{ row, names, onShow }} revision={match.revision} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

function Row({
  row,
  names,
  revision,
  onShow,
}: {
  row: AnalysisRow;
  names: readonly string[];
  revision: number;
  onShow: (revision: number) => void;
}) {
  const { name, description, perPlayer, timeline, values, problem } = row;
  const leaders = leadersAt(row, revision);
  const head = (
    <th scope="row" title={description}>
      {name}
    </th>
  );
  if (problem !== null) {
    return (
      <tr>
        {head}
        <td colSpan={names.length} className="broken">
          {problem}
        </td>
      </tr>
    );
  }
  const seats = perPlayer ? names.map((_, seat) => seat) : [0];
  const span = perPlayer ? undefined : names.length;
  return (
    <Fragment>
      <tr className={timeline ? 'has-line' : undefined}>
        {head}
        {seats.map((seat) => {
          const change = changeAt(row, revision, seat);
          return (
            <td key={seat} colSpan={span}>
              <b>{showValue(values[revision]?.[seat])}</b>
              {change !== null && (
                <span className="change">
                  {change > 0 ? '+' : '−'}
                  {showValue(Math.abs(change))}
                </span>
              )}
              {leaders.includes(seat) && (
                <span className="ahead" title="Ahead">
                  <Crown aria-hidden size={14} />
                  <span className="only-read">Ahead</span>
                </span>
              )}
            </td>
          );
        })}
      </tr>
      {timeline && (
        <tr>
          <td className="hint">Through the match</td>
          {seats.map((seat) => (
            <td key={seat} colSpan={span}>
              <Line
                {...{ row, seat, revision, onShow }}
                label={perPlayer ? `${name}, ${names[seat] ?? ''}` : name}
              />
            </td>
          ))}
        </tr>
      )}
    </Fragment>
  );
}

const HEIGHT = 28;

/** A click opens the move below it. With a keyboard, the replay has its own controls for that. */
function Line({
  row,
  seat,
  revision,
  label,
  onShow,
}: {
  row: AnalysisRow;
  seat: number;
  revision: number;
  label: string;
  onShow: (revision: number) => void;
}) {
  const last = row.values.length - 1;
  const points = useMemo(
    () =>
      lineOf(row, seat)
        .map(([x, y]) => `${(x * 100).toFixed(2)},${(2 + y * (HEIGHT - 4)).toFixed(2)}`)
        .join(' '),
    [row, seat],
  );
  const place = last === 0 ? 0 : (Math.min(revision, last) / last) * 100;
  return (
    <svg
      role="img"
      aria-label={`${label}: from ${showValue(row.values[0]?.[seat])} to ${showValue(row.values[last]?.[seat])}`}
      viewBox={`0 0 100 ${HEIGHT}`}
      preserveAspectRatio="none"
      onClick={({ clientX, currentTarget }) => {
        const { left, width } = currentTarget.getBoundingClientRect();
        if (width > 0) onShow(Math.round(((clientX - left) / width) * last));
      }}
    >
      <title>Click to open a move</title>
      <line x1={place} x2={place} y1={0} y2={HEIGHT} className="now" />
      <polyline points={points} />
    </svg>
  );
}

/** What is on its way, in the size that it will have. */
function Shapes() {
  return (
    <div role="status" className="analysis">
      <span className="only-read">Measuring the match…</span>
      {[3, 4].map((count) => (
        <div key={count} className="shapes" aria-hidden>
          <i className="title" />
          {Array.from({ length: count }, (_, index) => (
            <i key={index} />
          ))}
        </div>
      ))}
    </div>
  );
}
