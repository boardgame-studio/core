import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { PanelBottomClose, PanelBottomOpen, TriangleAlert } from 'lucide-react';
import type { Playback } from '../game/playback.js';
import { SidePanel } from '../side-panel.js';
import { ToolButton } from '../tool-button.js';
import type { AnalysisState } from './analysis.js';
import { Difference, ReplayControls } from './replay-controls.js';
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
  return (
    <SidePanel
      name="drawer"
      side="bottom"
      label="the drawer"
      className="drawer"
      foldsForMatch
      isInert={isInert}
    >
      {(isFolded, toggle) => (
        <section aria-label="Replay">
          {difference && (
            <Difference
              difference={difference}
              last={lastRevision}
              recorded={match.saved.revision}
            />
          )}
          <div className="replay-bar">
            <ToolButton
              icon={isFolded ? PanelBottomOpen : PanelBottomClose}
              name={isFolded ? 'Open the timeline' : 'Fold the timeline'}
              isCollapsed
              onClick={toggle}
            />
            <ReplayControls
              revision={match.revision}
              last={lastRevision}
              playback={playback}
              onShow={openMove}
              onPlay={setPlaying}
              onSpeed={setSpeed}
            />
            {isFolded && warnings.length > 0 && (
              <ToolButton
                icon={TriangleAlert}
                name="About this replay"
                hint={warnings.join(' ')}
                isCollapsed
                onClick={toggle}
              />
            )}
          </div>
          {!isFolded && (
            <ReplayRows
              {...{ settings, match, entries, hits, search, analysis, analytics, warnings }}
              last={lastRevision}
              onShow={openMove}
              {...(analyze && { onAnalyze: analyze })}
            />
          )}
        </section>
      )}
    </SidePanel>
  );
}
