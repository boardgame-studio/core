import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useId } from 'react';
import type { Playback } from '../game/playback.js';
import { SidePanel } from '../side-panel.js';
import type { AnalysisState } from './analysis.js';
import type { EventColors } from './event-colors.js';
import { Difference, ReplayButtons, ReplayPlace, ReplaySlider } from './replay-controls.js';
import { ReplayRows } from './replay-rows.js';
import type { Search } from './search.js';
import type { TimelineEntry } from './timeline.js';
import { VersionNote } from './version-note.js';

/**
 * What is below a replay. Folded, it is one bar with the controls. Open, it shows the moves of each
 * player and the graphs of the metrics, all on the same line of time.
 */
export function ReplayDrawer({
  settings,
  match,
  replay: { warnings, difference, lastRevision },
  entries,
  hits,
  search,
  colors,
  playback,
  analysis,
  analytics,
  controls: { openMove, setPlaying, setSpeed, analyze },
  isInert,
}: {
  settings: MatchSettings;
  match: MatchReport;
  replay: NonNullable<MatchReport['replay']>;
  entries: readonly TimelineEntry[];
  /** The moves that the search finds. */
  hits: ReadonlySet<number>;
  search: Search;
  colors: EventColors;
  playback: Playback;
  /** `null` until someone asks. */
  analysis: AnalysisState | null;
  /** The JSON of `analytics.json`, or nothing. */
  analytics: unknown;
  controls: {
    readonly openMove: (revision: number) => void;
    readonly setPlaying: (isPlaying: boolean) => void;
    readonly setSpeed: (speed: number) => void;
    readonly analyze?: () => void;
  };
  isInert: boolean;
}) {
  const id = useId();
  const { revision } = match;
  const place = { id, revision, last: lastRevision };
  return (
    <SidePanel
      name="drawer"
      side="bottom"
      label="the drawer"
      className="drawer"
      foldsForMatch
      isInert={isInert}
      tongue={{ open: 'Open the timeline', fold: 'Fold the timeline' }}
    >
      {(isFolded) => {
        const buttons = (
          <>
            <ReplayButtons
              revision={revision}
              last={lastRevision}
              playback={playback}
              onShow={openMove}
              onPlay={setPlaying}
              onSpeed={setSpeed}
            />
            <VersionNote warnings={warnings} isSame={difference === null} />
          </>
        );
        return (
          <section aria-label="Replay">
            {difference && (
              <Difference
                difference={difference}
                last={lastRevision}
                recorded={match.saved.revision}
              />
            )}
            {isFolded ? (
              <div className="replay-bar">
                {buttons}
                <div className="replay-position">
                  <ReplaySlider {...place} onShow={openMove} />
                  <ReplayPlace {...place} />
                </div>
              </div>
            ) : (
              <ReplayRows
                {...{ settings, match, entries, hits, search, colors }}
                {...{ analysis, analytics }}
                last={lastRevision}
                buttons={buttons}
                name={<ReplayPlace {...place} />}
                slider={<ReplaySlider {...place} onShow={openMove} />}
                onShow={openMove}
                {...(analyze && { onAnalyze: analyze })}
              />
            )}
          </section>
        );
      }}
    </SidePanel>
  );
}
