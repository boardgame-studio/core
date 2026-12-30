'use client';

import type { ReactNode } from 'react';
import {
  playerName,
  type BotProblems,
  type GameReports,
  type Report,
  type RulesProblem,
  type Times,
} from './reports.js';
import { duration, plural } from './words.js';

/** One match in numbers: what the game tracks, how long turns took, and what broke. */
export function ReportDetails({
  report,
  tracked,
}: {
  report: Report;
  tracked: GameReports['metrics'];
}) {
  const people = report.players.filter((player) => player.bot === null);
  const bots = report.players.flatMap((player) =>
    player.problems === null ? [] : [{ ...player, problems: player.problems }],
  );
  return (
    <div className="grid gap-5">
      {report.match !== null && <p>{plural(report.match.turns, 'turn')}</p>}
      <Tracked report={report} tracked={tracked} />
      {people.length > 0 && (
        <Table caption="Players" head={['Name', 'Turns', 'Median turn', '90% within', 'Longest']}>
          {people.map((player) => (
            <tr key={player.player}>
              <th scope="row">{playerName(player)}</th>
              <td>{player.times.count}</td>
              <td>{duration(player.times.medianMs)}</td>
              <td>{duration(player.times.p90Ms)}</td>
              <td>{duration(player.times.longestMs)}</td>
            </tr>
          ))}
        </Table>
      )}
      {bots.length > 0 && (
        <BotTable
          caption="Bots"
          rows={bots.map((player) => ({
            name: `${player.bot ?? ''} (player ${player.player.slice(1)})`,
            times: player.times,
            problems: player.problems,
          }))}
        />
      )}
      {report.problems.length > 0 && <Problems problems={report.problems} />}
      {report.timeouts > 0 && (
        <p>{plural(report.timeouts, 'time limit')} ran out, and the game moved on by itself.</p>
      )}
      <p className="text-sm text-quiet">
        A turn runs from when a player may act until their move is saved, so it includes time away
        from the game.
        {report.players.map(
          ({ player, standIn }) =>
            standIn && (
              <span key={player}>
                {' '}
                Player {player.slice(1)} left after move {standIn.after}, and a bot played on. The
                charts leave this match out.
              </span>
            ),
        )}
      </p>
    </div>
  );
}

/** The scores and what the game tracks, at the end of one match. */
function Tracked({ report, tracked }: { report: Report; tracked: GameReports['metrics'] }) {
  const { match, players } = report;
  if (match === null) {
    return (
      <p className="text-quiet">
        The game could not say how this match went. The times are still here.
      </p>
    );
  }
  const names = new Map(tracked.map(({ id, name }) => [id, name]));
  const rows = [
    ...(match.scores === null ? [] : [{ id: ' score', name: 'Score', values: match.scores }]),
    ...Object.entries(match.metrics).map(([id, { values }]) => ({
      id,
      name: names.get(id) ?? id,
      values,
    })),
  ];
  return (
    <>
      {rows.length > 0 && (
        <Table caption="At the end" head={['', ...players.map(playerName)]}>
          {rows.map(({ id, name, values }) => (
            <tr key={id}>
              <th scope="row">{name}</th>
              {values.length === players.length ? (
                values.map((value, seat) => <td key={seat}>{shownValue(value)}</td>)
              ) : (
                <td colSpan={players.length} className="text-center">
                  {shownValue(values[0] ?? null)}{' '}
                  <span className="text-sm text-quiet">whole match</span>
                </td>
              )}
            </tr>
          ))}
        </Table>
      )}
      {match.problems.length > 0 && (
        <div className="grid gap-1">
          <h3 className="text-lg">Metrics that failed</h3>
          <ul>
            {match.problems.map(({ metric, message }) => (
              <li key={metric} className="wrap-anywhere">
                {message}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function shownValue(value: number | boolean | string | null): string {
  if (value === null) return '–';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return typeof value === 'number'
    ? value.toLocaleString('en', { maximumFractionDigits: 2 })
    : value;
}

function Table({
  caption,
  head,
  children,
}: {
  caption: string;
  head: string[];
  children: ReactNode;
}) {
  return (
    <div className="overflow-x-auto" tabIndex={0} role="group" aria-label={caption}>
      <table className="w-full min-w-120 text-right text-[15px] tabular-nums [&_caption]:pb-2 [&_caption]:text-left [&_caption]:font-display [&_caption]:text-lg [&_caption]:font-bold [&_td]:border-t [&_td]:border-line [&_td]:py-2.5 [&_td]:pl-4 [&_th]:py-2 [&_th]:pl-4 [&_th]:font-medium [&_th:first-child]:pl-0 [&_th:first-child]:text-left [&_thead_th]:text-quiet [&_tbody_th]:border-t [&_tbody_th]:border-line">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

export function BotTable({
  caption,
  rows,
}: {
  caption: string;
  rows: { name: string; times: Times; problems: BotProblems }[];
}) {
  const count = (value: number) => (
    <td className={value > 0 ? 'font-semibold text-bad-ink' : undefined}>{value}</td>
  );
  return (
    <div className="grid gap-2.5">
      <Table
        caption={caption}
        head={[
          'Name',
          'Moves',
          'Median',
          'Longest',
          'Crashed',
          'Too slow',
          'Illegal move',
          'Random moves',
        ]}
      >
        {rows.map(({ name, times, problems }) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>{times.count}</td>
            <td>{duration(times.medianMs)}</td>
            <td>{duration(times.longestMs)}</td>
            {count(problems.crashed)}
            {count(problems.timedOut)}
            {count(problems.illegal)}
            <td>{problems.fallbacks}</td>
          </tr>
        ))}
      </Table>
      {rows.some(({ problems }) => problems.fallbacks > 0) && (
        <p className="text-sm text-quiet">
          Random moves were played when a bot failed. After several slow moves it is switched off,
          and all its moves are random.
        </p>
      )}
    </div>
  );
}

const STEPS: Record<string, string> = {
  start: 'Starting the match',
  command: 'A player’s move',
  timeout: 'The end of a time limit',
  fallback: 'A random move for a bot',
};

const CODES: Record<string, string> = {
  EXECUTION_TIMEOUT: 'took too long',
  EXECUTION_LIMIT: 'gave too much data or used too much memory',
  EXECUTION_ERROR: 'ended with an error in the game’s code',
  INVALID_RESULT: 'gave a result that the platform cannot use',
};

export function Problems({ problems }: { problems: RulesProblem[] }) {
  return (
    <div className="grid gap-2">
      <h3 className="text-lg">Errors in the rules</h3>
      <ul className="grid gap-1">
        {problems.map(({ step, code, count }) => (
          <li key={`${step} ${code}`}>
            {STEPS[step] ?? step} {CODES[code] ?? code}: {plural(count, 'time')}
          </li>
        ))}
      </ul>
    </div>
  );
}
