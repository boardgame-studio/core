import { ChevronDown, MonitorSmartphone, RotateCw } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState } from 'react';
import {
  DEFAULT_SCREEN,
  DEVICES,
  isDevice,
  nameOfScreen,
  RATIOS,
  readScreen,
  toScreen,
  turnScreen,
  type Screen,
  type Size,
} from './screens.js';

/** Chooses the screen of the preview: a popular device, an aspect ratio, or any size. */
export function ScreenChoice({
  screen,
  onChange,
  isCollapsed = false,
}: {
  screen: Screen;
  onChange: (screen: Screen) => void;
  /** Shows only an icon. */
  isCollapsed?: boolean;
}) {
  const name = nameOfScreen(screen);
  const isSideways = isWide(readScreen(screen));
  return (
    <Popover.Root>
      <Popover.Trigger
        className={isCollapsed ? 'tool icon-only' : 'select'}
        aria-label={`Screen: ${name}`}
        title={`Screen: ${name}`}
        aria-pressed={isCollapsed && screen !== DEFAULT_SCREEN ? true : undefined}
      >
        {isCollapsed ? (
          <MonitorSmartphone aria-hidden size={18} />
        ) : (
          <>
            <span className="chosen">{name}</span>
            <ChevronDown aria-hidden />
          </>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        {/* `tools.css` has a style only for what is inside `studio-tools`. */}
        <div className="studio-tools" style={{ display: 'contents' }}>
          <Popover.Content
            className="screen-menu"
            align="end"
            sideOffset={6}
            collisionPadding={8}
            aria-label="Screen"
          >
            <div className="screen-head">
              <button
                type="button"
                aria-pressed={screen === DEFAULT_SCREEN}
                onClick={() => {
                  onChange(DEFAULT_SCREEN);
                }}
              >
                Whole window
              </button>
              <button
                type="button"
                className="tool"
                disabled={readScreen(screen) === null}
                onClick={() => {
                  onChange(turnScreen(screen));
                }}
              >
                <RotateCw aria-hidden size={16} />
                Turn it
              </button>
            </div>
            {DEVICES.map(({ kind, devices }) => (
              <div key={kind} role="group" aria-label={kind}>
                <h3>{kind}</h3>
                <div className="screens">
                  {devices.map((device) => {
                    const { width, height } = device;
                    return (
                      <button
                        key={device.name}
                        type="button"
                        aria-pressed={isDevice(screen, device)}
                        onClick={() => {
                          onChange(`${width}x${height}`);
                        }}
                      >
                        {device.name}
                        <small>
                          {width} × {height}
                        </small>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div role="group" aria-label="Aspect ratios">
              <h3>Aspect ratios</h3>
              <div className="screens">
                {RATIOS.map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    aria-pressed={screen === ratio || screen === turnScreen(ratio)}
                    onClick={() => {
                      // A ratio stays the way that the screen is turned.
                      onChange(isSideways === false ? turnScreen(ratio) : ratio);
                    }}
                  >
                    {ratio}
                  </button>
                ))}
              </div>
            </div>
            <OwnSize screen={screen} onChange={onChange} />
          </Popover.Content>
        </div>
      </Popover.Portal>
    </Popover.Root>
  );
}

const isWide = (size: Size | null) => (size === null ? null : size.width >= size.height);

/** Two numbers for any other screen. They follow the choice of a device, to start from it. */
function OwnSize({ screen, onChange }: { screen: Screen; onChange: (screen: Screen) => void }) {
  const id = useId();
  const read = readScreen(screen);
  const [typed, setTyped] = useState<{ width: string; height: string } | null>(null);
  const [before, setBefore] = useState(screen);
  if (before !== screen) {
    setBefore(screen);
    if (typed && toScreen(Number(typed.width), Number(typed.height)) !== screen) setTyped(null);
  }
  const shown = typed ?? {
    width: read === null ? '' : String(read.width),
    height: read === null ? '' : String(read.height),
  };
  const type = (change: Partial<typeof shown>) => {
    const next = { ...shown, ...change };
    setTyped(next);
    const chosen = toScreen(Number(next.width), Number(next.height));
    if (chosen !== null) onChange(chosen);
  };
  return (
    <div role="group" aria-label="Your own">
      <h3>Your own</h3>
      <div className="own-size">
        <input
          type="number"
          min={1}
          step="any"
          aria-label="Width"
          aria-describedby={id}
          placeholder="Width"
          value={shown.width}
          onChange={({ target }) => {
            type({ width: target.value });
          }}
        />
        <span aria-hidden>×</span>
        <input
          type="number"
          min={1}
          step="any"
          aria-label="Height"
          aria-describedby={id}
          placeholder="Height"
          value={shown.height}
          onChange={({ target }) => {
            type({ height: target.value });
          }}
        />
      </div>
      <p id={id} className="hint">
        In pixels, from 200. Small numbers, such as 5 and 4, are an aspect ratio.
      </p>
    </div>
  );
}
