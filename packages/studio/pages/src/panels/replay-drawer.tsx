import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { PanelBottomClose, PanelBottomOpen } from 'lucide-react';
import { useId } from 'react';
import type { Playback } from '../game/playback.js';
import { SidePanel } from '../side-panel.js';
import { ToolButton } from '../tool-button.js';
import type { AnalysisState } from './analysis.js';
import { Difference, ReplayButtons, ReplayPlace, ReplaySlider } from './replay-controls.js';
import { ReplayRows } from './replay-rows.js';
import type { Search } from './search.js';
import type { TimelineEntry } from './timeline.js';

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
    >
      {(isFolded, toggle) => {
        const buttons = (
          <>
            <ToolButton
              icon={isFolded ? PanelBottomOpen : PanelBottomClose}
              name={isFolded ? 'Open the timeline' : 'Fold the timeline'}
              isCollapsed
              onClick={toggle}
            />
            <ReplayButtons
              revision={revision}
              last={lastRevision}
              playback={playback}
              onShow={openMove}
              onPlay={setPlaying}
              onSpeed={setSpeed}
            />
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
                {...{ settings, match, entries, hits, search, analysis, analytics, warnings }}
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
