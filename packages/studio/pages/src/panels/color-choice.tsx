import { Eraser } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ToolButton } from '../tool-button.js';
import { colorAt, cssOf, SUGGESTED, wheelPlaceOf, type EventColors } from './event-colors.js';

/** Selects all moves in the list, and gives the selected ones a color. */
export function ColorChoice({
  shown,
  selected,
  colors,
  onSelect,
  onColor,
}: {
  /** The moves in the list, which a search can make shorter. */
  shown: readonly number[];
  selected: ReadonlySet<number>;
  colors: EventColors;
  onSelect: (revisions: ReadonlySet<number>) => void;
  onColor: (color: string | null) => void;
}) {
  const id = useId();
  const isAll = shown.length > 0 && shown.every((revision) => selected.has(revision));
  const used = new Set([...selected].map((revision) => colors.get(revision) ?? null));
  /** The color of all selected moves, when they have the same. */
  const [common = null] = used.size === 1 ? used : [];
  return (
    <div className="color-choice" role="group" aria-label="Color the moves">
      <input
        id={id}
        type="checkbox"
        aria-label="Select all moves in the list"
        checked={isAll}
        ref={(box) => {
          if (box) box.indeterminate = selected.size > 0 && !isAll;
        }}
        onChange={() => {
          onSelect(new Set(selected.size > 0 ? [] : shown));
        }}
      />
      {selected.size === 0 ? (
        <label htmlFor={id} className="hint">
          Select moves to color them
        </label>
      ) : (
        <>
          <label htmlFor={id} role="status">
            {selected.size} selected
          </label>
          <span className="colors">
            {SUGGESTED.map(({ color, name }) => (
              <button
                key={color}
                type="button"
                className="dot"
                style={{ background: cssOf(color) }}
                aria-label={name}
                title={name}
                aria-pressed={common === color}
                onClick={() => {
                  onColor(color);
                }}
              />
            ))}
            <Wheel color={common} onColor={onColor} />
          </span>
          <ToolButton
            icon={Eraser}
            name="Remove the color"
            isCollapsed
            disabled={used.size === 1 && common === null}
            onClick={() => {
              onColor(null);
            }}
          />
        </>
      )}
    </div>
  );
}

/** Any color, from a wheel: the hue goes around, and the middle is white. */
function Wheel({ color, onColor }: { color: string | null; onColor: (color: string) => void }) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const place = (color === null ? null : wheelPlaceOf(color)) ?? { hue: 300, strength: 0.7 };
  const pick = ({ currentTarget, clientX, clientY }: PointerEvent) => {
    const box = currentTarget.getBoundingClientRect();
    const [x, y] = [clientX - box.left - box.width / 2, clientY - box.top - box.height / 2];
    const hue = (Math.round((Math.atan2(x, -y) * 180) / Math.PI) + 360) % 360;
    onColor(colorAt({ hue, strength: Math.min(1, Math.hypot(x, y) / (box.width / 2)) }));
  };
  const step = (event: KeyboardEvent) => {
    const [turn, out] = STEPS[event.key] ?? [0, 0];
    if (turn === 0 && out === 0) return;
    event.preventDefault();
    const hue = (Math.round(place.hue) + turn + 360) % 360;
    // White has no hue to turn, so the color never gets there with the keys.
    onColor(colorAt({ hue, strength: Math.min(1, Math.max(0.1, place.strength + out)) }));
  };
  const angle = (place.hue * Math.PI) / 180;
  return (
    <Popover.Root>
      <Popover.Trigger
        ref={setTrigger}
        type="button"
        className="dot wheel"
        aria-label="Color wheel"
        title="Color wheel"
        aria-pressed={color !== null && wheelPlaceOf(color) !== null}
      />
      {/* `tools.css` has a style only for what is inside `studio-tools`. */}
      <Popover.Portal container={trigger?.closest<HTMLElement>('.studio-tools') ?? null}>
        <Popover.Content
          className="color-wheel"
          aria-label="Color wheel"
          sideOffset={6}
          collisionPadding={8}
        >
          <div
            className="wheel"
            role="slider"
            tabIndex={0}
            aria-label="Color"
            aria-valuemin={0}
            aria-valuemax={360}
            aria-valuenow={Math.round(place.hue)}
            aria-valuetext={colorAt(place)}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              pick(event);
            }}
            onPointerMove={(event) => {
              if (event.currentTarget.hasPointerCapture(event.pointerId)) pick(event);
            }}
            onKeyDown={step}
          >
            <i
              style={{
                left: `${50 + 50 * place.strength * Math.sin(angle)}%`,
                top: `${50 - 50 * place.strength * Math.cos(angle)}%`,
                background: colorAt(place),
              }}
            />
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** How the arrow keys turn the hue, and move away from the middle. */
const STEPS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowRight: [5, 0],
  ArrowLeft: [-5, 0],
  ArrowUp: [0, 0.05],
  ArrowDown: [0, -0.05],
};
