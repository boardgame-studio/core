import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { ChevronFirst, ChevronLast, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { useId } from 'react';
import { SPEEDS, type Playback } from '../game/playback.js';
import { Select } from '../select.js';
import { ToolButton } from '../tool-button.js';

/** Controls a recorded match like a film. */
export function ReplayBar({
  match: { revision, saved },
  replay: { warnings, difference, lastRevision },
  playback: { isPlaying, speed },
  onShow,
  onPlay,
  onSpeed,
  isCollapsed,
}: {
  match: MatchReport;
  replay: NonNullable<MatchReport['replay']>;
  playback: Playback;
  onShow: (revision: number) => void;
  onPlay: (isPlaying: boolean) => void;
  onSpeed: (speed: number) => void;
  /** Shows only the controls, as icons. */
  isCollapsed: boolean;
}) {
  const id = useId();
  const nextSpeed = SPEEDS[(SPEEDS.findIndex((item) => item === speed) + 1) % SPEEDS.length] ?? 1;
  return (
    <section className="replay-bar" aria-label="Replay">
      <div className="replay-buttons">
        <ToolButton
          icon={ChevronFirst}
          name="To the start"
          tone="step"
          isCollapsed
          disabled={revision === 0}
          onClick={() => {
            onShow(0);
          }}
        />
        <ToolButton
          icon={SkipBack}
          name="Back"
          tone="step"
          isCollapsed={isCollapsed}
          disabled={revision === 0}
          onClick={() => {
            onShow(revision - 1);
          }}
        />
        <ToolButton
          icon={isPlaying ? Pause : Play}
          name={isPlaying ? 'Stop' : 'Play'}
          tone={isPlaying ? 'hold' : 'go'}
          isCollapsed={isCollapsed}
          disabled={revision === lastRevision && !isPlaying}
          onClick={() => {
            onPlay(!isPlaying);
          }}
        />
        <ToolButton
          icon={SkipForward}
          name="Next"
          tone="step"
          isCollapsed={isCollapsed}
          disabled={revision === lastRevision}
          onClick={() => {
            onShow(revision + 1);
          }}
        />
        <ToolButton
          icon={ChevronLast}
          name="To the end"
          tone="step"
          isCollapsed
          disabled={revision === lastRevision}
          onClick={() => {
            onShow(lastRevision);
          }}
        />
        {isCollapsed ? (
          <button
            type="button"
            className="tool icon-only"
            aria-label={`Speed: ${speed}×`}
            title={`Speed: ${speed}×. Click for ${nextSpeed}×`}
            onClick={() => {
              onSpeed(nextSpeed);
            }}
          >
            {speed}×
          </button>
        ) : (
          <label>
            Speed{' '}
            <Select
              label="Speed"
              value={String(speed)}
              options={SPEEDS.map((option) => ({ value: String(option), label: `${option}×` }))}
              onChange={(next) => {
                onSpeed(Number(next));
              }}
            />
          </label>
        )}
      </div>
      {isCollapsed ? (
        <p className="replay-place" title={`Revision ${revision} of ${lastRevision}`}>
          {revision}
          <span>of {lastRevision}</span>
        </p>
      ) : (
        <>
          <div className="replay-position">
            <label htmlFor={id}>
              Revision {revision} of {lastRevision}
            </label>
            <input
              id={id}
              type="range"
              min={0}
              max={lastRevision}
              value={revision}
              onChange={({ target }) => {
                onShow(target.valueAsNumber);
              }}
            />
          </div>
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
          {difference && (
            <div role="alert" className="problem">
              <p>
                The rules do not give the same match any more. The first difference is at revision{' '}
                {difference.revision}, in <code>{difference.path}</code>.
                {lastRevision < saved.revision &&
                  ` The replay ends after revision ${lastRevision}.`}
              </p>
              <dl>
                <dt>Recorded</dt>
                <dd>
                  <code>{describe(difference.expected)}</code>
                </dd>
                <dt>Now</dt>
                <dd>
                  <code>{describe(difference.actual)}</code>
                </dd>
              </dl>
            </div>
          )}
        </>
      )}
    </section>
  );
}

function describe(value: unknown): string {
  return value === undefined ? 'nothing' : JSON.stringify(value);
}
