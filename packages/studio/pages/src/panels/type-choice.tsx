import { ChevronDown, Eraser } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useId, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ToolButton } from '../tool-button.js';
import { typeOf } from './search.js';
import type { TimelineEntry } from './timeline.js';
import { colorAt, cssOf, SUGGESTED, wheelPlaceOf, type TypeColors } from './type-colors.js';

/** A dropdown with the types of a match. It chooses those that the search finds, and their colors. */
export function TypeChoice({
  entries,
  types,
  chosen,
  colors,
  onChange,
  onColor,
}: {
  entries: readonly TimelineEntry[];
  /** All types of the match. */
  types: readonly string[];
  /** Those that the search finds. None is the same as all. */
  chosen: readonly string[];
  colors: TypeColors;
  onChange: (types: readonly string[]) => void;
  onColor: (type: string, color: string | null) => void;
}) {
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  /** The type whose colors are open. */
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const [first = 'All types', ...more] = chosen;
  return (
    <Popover.Root
      onOpenChange={() => {
        setOpen(null);
      }}
    >
      <Popover.Trigger
        ref={setTrigger}
        type="button"
        className="select"
        aria-label={`Types: ${chosen.length === 0 ? 'all' : chosen.join(', ')}`}
      >
        <span className="chosen">{more.length === 0 ? first : `${chosen.length} types`}</span>
        <ChevronDown aria-hidden />
      </Popover.Trigger>
      {/* `tools.css` has a style only for what is inside `studio-tools`. */}
      <Popover.Portal container={trigger?.closest<HTMLElement>('.studio-tools') ?? null}>
        <Popover.Content
          className="type-choice"
          aria-label="Types"
          align="end"
          sideOffset={6}
          collisionPadding={8}
        >
          <label>
            <input
              type="checkbox"
              checked={chosen.length === 0}
              onChange={() => {
                onChange([]);
              }}
            />
            All types
          </label>
          <ul>
            {types.map((type, index) => {
              const color = colors.get(type) ?? null;
              const palette = `${id}-${index}`;
              return (
                <li key={type}>
                  <div className="type">
                    <label>
                      <input
                        type="checkbox"
                        checked={chosen.includes(type)}
                        onChange={({ target }) => {
                          onChange(
                            types.filter((one) =>
                              one === type ? target.checked : chosen.includes(one),
                            ),
                          );
                        }}
                      />
                      <span className="name">{type}</span>
                      <Count entries={entries} type={type} />
                    </label>
                    <button
                      type="button"
                      className={color === null ? 'dot none' : 'dot'}
                      style={color === null ? undefined : { background: cssOf(color) }}
                      aria-label={`Color of ${type}`}
                      title={`Color of ${type}`}
                      aria-expanded={open === type}
                      aria-controls={palette}
                      onClick={() => {
                        setOpen(open === type ? null : type);
                      }}
                    />
                  </div>
                  {open === type && (
                    <Palette
                      id={palette}
                      type={type}
                      color={color}
                      onColor={(next) => {
                        onColor(type, next);
                      }}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** How many moves have the type, as their command or as one of their events. */
function Count({ entries, type }: { entries: readonly TimelineEntry[]; type: string }) {
  const count = entries.filter(({ command, events }) =>
    [command, ...events.map(({ value }) => value)].some((value) => typeOf(value) === type),
  ).length;
  return (
    <span className="count" title={count === 1 ? 'In 1 move' : `In ${count} moves`}>
      {count}
    </span>
  );
}

function Palette({
  id,
  type,
  color,
  onColor,
}: {
  id: string;
  type: string;
  color: string | null;
  onColor: (color: string | null) => void;
}) {
  return (
    <div id={id} className="palette" role="group" aria-label={`Colors for ${type}`}>
      {SUGGESTED.map(({ color: suggested, name }) => (
        <button
          key={suggested}
          type="button"
          className="dot"
          style={{ background: cssOf(suggested) }}
          aria-label={name}
          title={name}
          aria-pressed={color === suggested}
          onClick={() => {
            onColor(suggested);
          }}
        />
      ))}
      <Wheel color={color} onColor={onColor} />
      <ToolButton
        icon={Eraser}
        name="Remove the color"
        isCollapsed
        disabled={color === null}
        onClick={() => {
          onColor(null);
        }}
      />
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
