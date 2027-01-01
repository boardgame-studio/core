import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useId } from 'react';
import type { PlayedBuild } from '../game/own-build.js';
import type { Playback } from '../game/playback.js';
import { SidePanel } from '../side-panel.js';
import type { AnalysisState } from './analysis.js';
import { Difference, ReplayButtons, ReplayPlace, ReplaySlider } from './replay-controls.js';
import { ReplayRows } from './replay-rows.js';
import type { Search } from './search.js';
import type { TimelineEntry } from './timeline.js';
import type { MoveColors } from './type-colors.js';
import { VersionNote } from './version-note.js';

interface ReplayProps {
  settings: MatchSettings;
  match: MatchReport;
  replay: NonNullable<MatchReport['replay']>;
  entries: readonly TimelineEntry[];
  /** The moves that the search finds. */
  hits: ReadonlySet<number>;
  search: Search;
  colors: MoveColors;
  playback: Playback;
  /** `null` until someone asks. */
  analysis: AnalysisState | null;
  /** The JSON of `analytics.json`, or nothing. */
  analytics: unknown;
  playedBuild: PlayedBuild | null;
  controls: {
    readonly openMove: (revision: number) => void;
    readonly setPlaying: (isPlaying: boolean) => void;
    readonly setSpeed: (speed: number) => void;
    readonly analyze?: () => void;
  };
}

/** What is below a replay, when the tools are beside it. */
export function ReplayDrawer({ isInert, ...props }: ReplayProps & { isInert: boolean }) {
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
      {(isFolded) => <ReplaySection {...props} isShort={isFolded} />}
    </SidePanel>
  );
}

/**
 * The controls of a replay. A short one is a bar with a slider. Else it also shows the moves of each
 * player and the graphs of the metrics, all on the same line of time.
 */
export function ReplaySection({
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
  playedBuild,
  controls: { openMove, setPlaying, setSpeed, analyze },
  isShort,
}: ReplayProps & { isShort: boolean }) {
  const id = useId();
  const { revision } = match;
  // The handle follows the hand, and the game comes as fast as it can.
  const place = { id, revision: playback.target ?? revision, last: lastRevision };
  const buttons = (
    <>
      <ReplayButtons
        revision={place.revision}
        last={lastRevision}
        playback={playback}
        onShow={openMove}
        onPlay={setPlaying}
        onSpeed={setSpeed}
      />
      <VersionNote warnings={warnings} isSame={difference === null} played={playedBuild} />
    </>
  );
  return (
    <section aria-label="Replay" className={isShort ? 'replay short' : 'replay'}>
      {difference && (
        <Difference
          difference={difference}
          last={lastRevision}
          recorded={match.saved.revision}
          played={playedBuild}
        />
      )}
      {isShort ? (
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
}
