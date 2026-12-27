import { ChevronDown, Volume2, VolumeX } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState, useSyncExternalStore } from 'react';
import { changeSound, DEFAULT_SOUND, onSoundChange, readSound } from './volumes.js';

/**
 * Turns all sound off and on with one click. The menu beside it has the volumes. Every game follows
 * them, so show it only for a game that uses sound.
 */
export function SoundButton() {
  const { isOn, effects, music } = useSyncExternalStore(
    onSoundChange,
    readSound,
    () => DEFAULT_SOUND,
  );
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const Icon = isOn ? Volume2 : VolumeX;
  const name = isOn ? 'Turn the sound off' : 'Turn the sound on';
  return (
    // `tools.css` has a style only for what is inside `studio-tools`, so the menu is in here too.
    <div className="studio-tools">
      <div ref={setPlace} className="sound">
        <button
          type="button"
          className={isOn ? 'speaker' : 'speaker off'}
          aria-label={name}
          title={name}
          onClick={() => {
            changeSound({ isOn: !isOn });
          }}
        >
          <Icon aria-hidden size={20} />
        </button>
        <Popover.Root>
          <Popover.Trigger className="volumes" aria-label="Volume" title="Volume">
            <ChevronDown aria-hidden size={16} />
          </Popover.Trigger>
          <Popover.Portal container={place}>
            <Popover.Content className="sound-menu" align="end" sideOffset={6} aria-label="Volume">
              <Volume
                label="Effects"
                value={isOn ? effects : 0}
                onChange={(next) => {
                  setVolume('effects', next);
                }}
              />
              <Volume
                label="Music"
                value={isOn ? music : 0}
                onChange={(next) => {
                  setVolume('music', next);
                }}
              />
              <p>For all games.</p>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      </div>
    </div>
  );
}

function Volume({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  const percent = Math.round(value * 100);
  return (
    <div className="volume">
      <label htmlFor={id}>{label}</label>
      <output htmlFor={id}>{percent === 0 ? 'Off' : `${String(percent)}%`}</output>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={percent}
        aria-valuetext={percent === 0 ? 'Off' : undefined}
        onChange={(event) => {
          onChange(event.target.valueAsNumber / 100);
        }}
      />
    </div>
  );
}

/** Moving a slider while all sound is off turns on only what it moves. */
function setVolume(kind: 'effects' | 'music', value: number): void {
  changeSound({
    ...(readSound().isOn ? {} : { effects: 0, music: 0 }),
    [kind]: value,
    isOn: true,
  });
}
