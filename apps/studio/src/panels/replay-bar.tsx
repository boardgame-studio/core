import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { useId } from 'react';
import { SPEEDS, type Playback } from '../game/playback.js';

/** Controls a recorded match like a film. */
export function ReplayBar({
  match: { revision, saved },
  replay: { warnings, difference, lastRevision },
  playback: { isPlaying, speed },
  onShow,
  onPlay,
  onSpeed,
}: {
  match: MatchReport;
  replay: NonNullable<MatchReport['replay']>;
  playback: Playback;
  onShow: (revision: number) => void;
  onPlay: (isPlaying: boolean) => void;
  onSpeed: (speed: number) => void;
}) {
  const id = useId();
  return (
    <section className="replay-bar" aria-label="Replay">
      <div className="replay-buttons">
        <button
          type="button"
          disabled={revision === 0}
          onClick={() => {
            onShow(revision - 1);
          }}
        >
          Back
        </button>
        <button
          type="button"
          className="primary"
          disabled={revision === lastRevision && !isPlaying}
          onClick={() => {
            onPlay(!isPlaying);
          }}
        >
          {isPlaying ? 'Stop' : 'Play'}
        </button>
        <button
          type="button"
          disabled={revision === lastRevision}
          onClick={() => {
            onShow(revision + 1);
          }}
        >
          Next
        </button>
        <label>
          Speed{' '}
          <select
            value={speed}
            onChange={({ target }) => {
              onSpeed(Number(target.value));
            }}
          >
            {SPEEDS.map((option) => (
              <option key={option} value={option}>
                {option}×
              </option>
            ))}
          </select>
        </label>
      </div>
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
            {lastRevision < saved.revision && ` The replay ends after revision ${lastRevision}.`}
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
    </section>
  );
}

function describe(value: unknown): string {
  return value === undefined ? 'nothing' : JSON.stringify(value);
}
