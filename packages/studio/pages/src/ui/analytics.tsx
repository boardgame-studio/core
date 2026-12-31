'use client';

import { ChartColumn, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import {
  botFailures,
  endingName,
  errorCount,
  playerName,
  type ChartSettings,
  type GameReports,
  type Report,
  type Summary,
} from './reports.js';
import { duration, plural } from './words.js';
import { Bars, Shares } from './charts.js';
import { Badge } from './badge.js';
import { Button } from './button.js';
import { Card, CardTitle } from './card.js';
import { cn } from './cn.js';
import { Confirm } from './dialog.js';
import { SelectField } from './field.js';
import { State } from './state.js';
import { describeMatch, MatchRow } from './match-row.js';
import { BotTable, Problems, ReportDetails } from './report-details.js';
import { DeleteSelected, SelectBar, SelectBox } from './select-box.js';
import { useSelection, type Selection } from './selection.js';
import { useTimeText } from './time.js';

const ALL = 'all';
const NOTHING = 'nothing';

/** The same words at the start of a line. */
const titled = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The names of a game's builds by their numbers. The reports know only the numbers. */
export type BuildNames = Readonly<Record<number, string>>;

/** The matches that the page shows. */
export interface Chosen {
  build: number | null;
  /** The build whose charts are beside those of the first. */
  with: number | null;
  who: 'people' | 'bots' | null;
}

/**
 * How the matches of a game went and ran, for its designer. The site and the Studio show the same.
 * `children` are the charts.
 */
export function Analytics({
  names,
  data,
  chosen: { build, who, with: other },
  isLoading,
  onChoose,
  onDelete,
  watch,
  children,
}: {
  names: BuildNames;
  data: GameReports;
  chosen: Chosen;
  /** Another choice is on its way. */
  isLoading: boolean;
  onChoose: (chosen: Chosen) => void;
  /** Deletes the reports of some matches, of a build, or all. Without it, the page only shows them. */
  onDelete?: (which: { matchIds?: readonly string[]; build?: number }) => void;
  /** What leads to the replay of a match. */
  watch: (matchId: string) => ReactNode;
  children: ReactNode;
}) {
  const nameOf = (number: number) => `build ${names[number] ?? number}`;
  const { count, selected, builds, reports } = data;
  const chosen = builds.find((item) => item.build === build);
  const others = [
    ...new Set([...builds.map((item) => item.build), ...(other === null ? [] : [other])]),
  ].filter((item) => item !== build);
  const shown = reports.filter(
    (item) =>
      (build === null || item.build === build) &&
      (who === null || (who === 'bots') === item.players.some(({ bot }) => bot !== null)),
  );

  const selection = useSelection(shown.map(({ matchId }) => matchId));

  const choose = (next: Partial<Chosen>) => {
    onChoose({ build, with: other, who, ...next });
  };

  if (count === 0) {
    return (
      <State icon={ChartColumn} title="No numbers yet">
        A match gets its report when it ends: who won, how long turns took, how the bots did and
        what your game tracks. Playtests count for their build. Only you see the reports.
      </State>
    );
  }
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap gap-4">
          <SelectField
            label="Build"
            className="w-52"
            value={build === null ? ALL : String(build)}
            onValueChange={(value) => {
              choose({ build: value === ALL ? null : Number(value) });
            }}
            options={[
              { value: ALL, label: 'All builds' },
              // The build of an old address may have no reports.
              ...(build !== null && chosen === undefined
                ? [{ value: String(build), label: titled(nameOf(build)) }]
                : []),
              ...builds.map((item) => ({
                value: String(item.build),
                label: titled(nameOf(item.build)),
              })),
            ]}
          />
          <SelectField
            label="Players"
            className="w-52"
            value={who ?? ALL}
            onValueChange={(value) => {
              choose({ who: value === 'people' || value === 'bots' ? value : null });
            }}
            options={[
              { value: ALL, label: 'All matches' },
              { value: 'people', label: 'Only people' },
              { value: 'bots', label: 'With bots' },
            ]}
          />
          {(others.length > 0 || other !== null) && (
            <SelectField
              label="Compare the charts with"
              className="w-52"
              value={other === null ? NOTHING : String(other)}
              onValueChange={(value) => {
                choose({ with: value === NOTHING ? null : Number(value) });
              }}
              options={[
                { value: NOTHING, label: 'Nothing' },
                ...others.map((item) => ({ value: String(item), label: titled(nameOf(item)) })),
              ]}
            />
          )}
        </div>
        {onDelete && (
          <Confirm
            trigger={
              <Button look="ghost">
                <Trash2 aria-hidden />
                {chosen ? `Delete reports of ${nameOf(chosen.build)}` : 'Delete all reports'}
              </Button>
            }
            title={
              chosen
                ? `Delete every report of ${nameOf(chosen.build)}?`
                : `Delete ${count === 1 ? 'the only report' : `all ${count} reports`} of this game?`
            }
            text="The numbers on this page go with them. This cannot be undone. The matches themselves stay."
            action="Delete them"
            cancel="Keep them"
            onConfirm={() => {
              onDelete(chosen ? { build: chosen.build } : {});
            }}
          />
        )}
      </div>
      <div aria-busy={isLoading} className={cn('grid gap-5', isLoading && 'opacity-60')}>
        {selected.matches === 0 ? (
          <State icon={ChartColumn} title="No such matches yet">
            Choose another build or other players.
          </State>
        ) : (
          <Numbers summary={selected} />
        )}
        {children}
        {build === null && who === null && <Compare names={names} builds={builds} />}
      </div>
      <Card className="grid gap-3">
        <CardTitle>Matches</CardTitle>
        {shown.length === 0 && (
          <p className="text-quiet">None among the latest {plural(reports.length, 'report')}.</p>
        )}
        {onDelete && (
          <SelectBar selection={selection} count={shown.length}>
            <DeleteSelected
              selection={selection}
              one="report"
              text="The numbers above change too. This cannot be undone. The matches themselves stay."
              onDelete={(matchIds) => {
                onDelete({ matchIds });
              }}
            />
          </SelectBar>
        )}
        <ul>
          {shown.map((report) => (
            <MatchReport
              build={names[report.build] ?? String(report.build)}
              key={report.matchId}
              report={report}
              tracked={data.metrics}
              watch={watch}
              {...(onDelete && {
                selection,
                onDelete: () => {
                  onDelete({ matchIds: [report.matchId] });
                },
              })}
            />
          ))}
        </ul>
        {count > reports.length && (
          <p className="text-sm text-quiet">
            The latest {reports.length} of {count} reports.
          </p>
        )}
      </Card>
    </>
  );
}

function Numbers({ summary }: { summary: Summary }) {
  const { matches, endings, turns, timeouts, bots, problems } = summary;
  const failures = botFailures(bots);
  const errors = errorCount(problems);
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Figure name="Matches" value={String(matches)} />
        <Figure
          name="Median turn"
          value={duration(turns.medianMs)}
          note={`9 of 10 within ${duration(turns.p90Ms)}`}
        />
        <Figure
          name="Bot failures"
          value={String(failures)}
          bad={failures > 0}
          note={bots.length === 0 ? 'No bot has played' : undefined}
        />
        <Figure name="Errors in the rules" value={String(errors)} bad={errors > 0} />
      </dl>
      <Card className="grid gap-4">
        <CardTitle>How matches ended</CardTitle>
        <Shares
          parts={[
            { name: 'Finished', value: endings.finished, color: 'bg-learn' },
            { name: 'Not finished', value: endings.abandoned, color: 'bg-quiet/60' },
            { name: 'Stopped', value: endings.stopped, color: 'bg-bad' },
          ]}
        />
        {timeouts > 0 && (
          <p className="text-quiet">{plural(timeouts, 'time limit')} ran out during moves.</p>
        )}
      </Card>
      {bots.length > 0 && (
        <Card className="grid gap-3">
          <BotTable
            caption="Bots"
            rows={bots.map((item) => ({ name: item.bot, times: item.times, problems: item }))}
          />
        </Card>
      )}
      {problems.length > 0 && (
        <Card>
          <Problems problems={problems} />
        </Card>
      )}
      <p className="text-sm text-quiet">
        Playtests of a build count too. Medians over many matches are approximate.
      </p>
    </>
  );
}

function Compare({ names, builds }: { names: BuildNames; builds: GameReports['builds'] }) {
  const played = builds
    .filter((item) => item.matches > 0)
    .toSorted((a, b) => b.build - a.build)
    .slice(0, 8);
  if (played.length < 2) return null;
  const name = (build: number) => `Build ${names[build] ?? build}`;
  const timed = played.flatMap(({ build, turns }) =>
    turns.medianMs === null ? [] : [{ name: name(build), value: turns.medianMs }],
  );
  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card className="grid content-start gap-4">
        <CardTitle>Matches by build</CardTitle>
        <Bars items={played.map((item) => ({ name: name(item.build), value: item.matches }))} />
      </Card>
      {timed.length > 0 && (
        <Card className="grid content-start gap-4">
          <CardTitle>Median turn by build</CardTitle>
          <Bars items={timed} format={duration} />
        </Card>
      )}
    </div>
  );
}

function Figure({
  name,
  value,
  note,
  bad = false,
}: {
  name: string;
  value: string;
  note?: string | undefined;
  bad?: boolean;
}) {
  return (
    <div className="grid content-start gap-0.5 rounded-xl border border-line bg-surface p-4">
      <dt className="text-[15px] text-quiet">{name}</dt>
      <dd className={cn('font-display text-[28px] leading-tight font-bold', bad && 'text-bad-ink')}>
        {value}
      </dd>
      {note !== undefined && <dd className="text-sm text-quiet">{note}</dd>}
    </div>
  );
}

function MatchReport({
  build,
  report,
  tracked,
  watch,
  selection,
  onDelete,
}: {
  /** Such as `1.2.0`. */
  build: string;
  report: Report;
  tracked: GameReports['metrics'];
  watch: (matchId: string) => ReactNode;
  selection?: Selection;
  onDelete?: () => void;
}) {
  const timeOf = useTimeText(true);
  const winners = report.match?.winners?.flatMap((seat) => {
    const player = report.players[seat];
    return player === undefined ? [] : [playerName(player)];
  });
  const failures = botFailures(report.players.map(({ problems }) => problems));
  const errors = errorCount(report.problems);
  return (
    <MatchRow
      at={report.endedAt}
      badges={
        <>
          <Badge>{endingName(report)}</Badge>
          {!report.playtest && <Badge>Real match</Badge>}
          {failures > 0 && <Badge isBad>{plural(failures, 'bot failure')}</Badge>}
          {errors > 0 && <Badge isBad>{plural(errors, 'error')}</Badge>}
        </>
      }
      line={describeMatch({
        build,
        players: report.players.map(playerName),
        moves: report.moves,
        winners: winners ?? null,
        tookMs: report.endedAt - report.startedAt,
      })}
      select={
        selection && (
          <SelectBox
            id={report.matchId}
            name={`the match of ${timeOf(report.endedAt)}`}
            selection={selection}
          />
        )
      }
      actions={
        <>
          {report.kept && watch(report.matchId)}
          {onDelete && (
            <Confirm
              trigger={
                <Button size="small" look="ghost" aria-label="Delete this report">
                  <Trash2 aria-hidden />
                </Button>
              }
              title="Delete this report?"
              text="It also leaves the numbers above. This cannot be undone. The match itself stays."
              action="Delete it"
              cancel="Keep it"
              onConfirm={onDelete}
            />
          )}
        </>
      }
    >
      <ReportDetails report={report} tracked={tracked} />
    </MatchRow>
  );
}

/** Where the choice of charts comes from, and what is wrong with it. */
export function ChartSettingsNote({ settings: { own, problem } }: { settings: ChartSettings }) {
  if (problem !== null) {
    return (
      <div
        role="status"
        className="grid gap-2 rounded-xl border border-line bg-raised px-5.5 py-4 text-[15px]"
      >
        <p className="font-semibold">These are the usual charts, not yours</p>
        <p className="whitespace-pre-line text-quiet wrap-anywhere">{problem}</p>
        <p className="text-quiet">
          Correct <code>analytics.json</code> in your project, then upload the build again. It needs
          no new version.
        </p>
      </div>
    );
  }
  return (
    <p className="text-sm text-quiet">
      {own ? (
        <>
          <code>analytics.json</code> of your game chooses these charts. After a change, upload the
          same build again.
        </>
      ) : (
        <>
          These are the usual charts. A file <code>analytics.json</code> in your game chooses
          others. Add it, then upload the same build again.
        </>
      )}
    </p>
  );
}
