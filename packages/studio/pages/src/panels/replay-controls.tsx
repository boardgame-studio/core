import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { ChevronFirst, ChevronLast, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import type { PlayedBuild } from '../game/own-build.js';
import { SPEEDS, type Playback } from '../game/playback.js';
import { Select } from '../select.js';
import { ToolButton } from '../tool-button.js';

type Replay = NonNullable<MatchReport['replay']>;

/** Controls a recorded match like a film. */
export function ReplayButtons({
  revision,
  last,
  playback: { isPlaying, speed },
  onShow,
  onPlay,
  onSpeed,
}: {
  revision: number;
  last: number;
  playback: Playback;
  onShow: (revision: number) => void;
  onPlay: (isPlaying: boolean) => void;
  onSpeed: (speed: number) => void;
}) {
  const go = (to: number) => ({
    isCollapsed: true,
    disabled: revision === to || to < 0 || to > last,
    onClick: () => {
      onShow(to);
    },
  });
  return (
    <div className="replay-buttons">
      <ToolButton icon={ChevronFirst} name="To the start" {...go(0)} />
      <ToolButton icon={SkipBack} name="Back" {...go(revision - 1)} />
      <ToolButton
        icon={isPlaying ? Pause : Play}
        name={isPlaying ? 'Stop' : 'Play'}
        look="main"
        isCollapsed
        disabled={revision === last && !isPlaying}
        onClick={() => {
          onPlay(!isPlaying);
        }}
      />
      <ToolButton icon={SkipForward} name="Next" {...go(revision + 1)} />
      <ToolButton icon={ChevronLast} name="To the end" {...go(last)} />
      <Select
        label="Speed"
        value={String(speed)}
        options={SPEEDS.map((option) => ({ value: String(option), label: `${option}×` }))}
        onChange={(next) => {
          onSpeed(Number(next));
        }}
      />
    </div>
  );
}

/** Goes to any revision. */
export function ReplaySlider({
  id,
  revision,
  last,
  onShow,
}: {
  id: string;
  revision: number;
  last: number;
  onShow: (revision: number) => void;
}) {
  return (
    <input
      id={id}
      type="range"
      min={0}
      max={last}
      value={revision}
      onChange={({ target }) => {
        onShow(target.valueAsNumber);
      }}
    />
  );
}

/** Names the slider, as wide for each revision, so that the slider keeps its size. */
export function ReplayPlace({
  id,
  revision,
  last,
}: {
  id: string;
  revision: number;
  last: number;
}) {
  return (
    <label htmlFor={id} className="replay-place">
      Revision {String(revision).padStart(String(last).length, '\u2007')} of {last}
    </label>
  );
}

/** Says from where the rules of today give another match than the recorded one. */
export function Difference({
  difference: { revision, path, expected, actual },
  last,
  recorded,
  played,
}: {
  difference: NonNullable<Replay['difference']>;
  last: number;
  /** The last revision of the recorded match. */
  recorded: number;
  /** The build of its version, when it was tried. */
  played: PlayedBuild | null;
}) {
  return (
    <div role="alert" className="problem difference">
      <p>
        The rules do not give the same match any more. The first difference is at revision{' '}
        {revision}, in <code>{path}</code>.
        {played?.isUsed === false &&
          ` The build ${played.version} gives another match too, so it is not the one that was played.`}
        {last < recorded && ` The replay ends after revision ${last}.`}
      </p>
      <dl>
        <dt>Recorded</dt>
        <dd>
          <code>{describe(expected)}</code>
        </dd>
        <dt>Now</dt>
        <dd>
          <code>{describe(actual)}</code>
        </dd>
      </dl>
    </div>
  );
}

function describe(value: unknown): string {
  return value === undefined ? 'nothing' : JSON.stringify(value);
}
