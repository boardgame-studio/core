import type { MatchReport } from '@boardgame-studio/studio-protocol';
import { useMemo, useState, type CSSProperties } from 'react';

/** The suggested colors, by their names in the theme. They differ from those of the first players. */
export const SUGGESTED = [
  { color: 'pick-1', name: 'Yellow' },
  { color: 'pick-2', name: 'Cyan' },
  { color: 'pick-3', name: 'Violet' },
  { color: 'pick-4', name: 'Lime' },
  { color: 'pick-5', name: 'Red' },
  { color: 'pick-6', name: 'White' },
] as const;

/** The colors that the designer gave to moves, by revision: a suggested one, or six hex digits. */
export type EventColors = ReadonlyMap<number, string>;

const HEX = /^#[\da-f]{6}$/;
const isColor = (value: unknown): value is string =>
  typeof value === 'string' && (HEX.test(value) || SUGGESTED.some(({ color }) => color === value));

export const cssOf = (color: string): string => (HEX.test(color) ? color : `var(--${color})`);

/** The colors of the bar beside a move in a list. */
export const styleOf = (player: string | undefined, color: string | undefined): CSSProperties =>
  ({
    '--mover': player,
    ...(color !== undefined && { '--event': cssOf(color) }),
  }) as CSSProperties;

/** Reads what the browser kept. What is not a color of a move is left out. */
export function parseColors(text: string | null): EventColors {
  try {
    const kept: unknown = JSON.parse(text ?? '{}');
    if (typeof kept !== 'object' || kept === null) return new Map();
    return new Map(
      Object.entries(kept).flatMap(([key, color]) =>
        /^\d+$/.test(key) && isColor(color) ? [[Number(key), color] as const] : [],
      ),
    );
  } catch {
    return new Map();
  }
}

/** The colors after `revisions` got one, or lost theirs with `null`. */
export function withColor(
  colors: EventColors,
  revisions: Iterable<number>,
  color: string | null,
): EventColors {
  const next = new Map(colors);
  for (const revision of revisions) {
    if (color === null) next.delete(revision);
    else next.set(revision, color);
  }
  return next;
}

/** The colors of the moves of a match. Only this browser keeps them, in its local storage. */
export function useEventColors(
  match: MatchReport | null,
): [EventColors, (revisions: Iterable<number>, color: string | null) => void] {
  // The seed is what a match has of its own.
  const key = match && `bgs:event-colors:${match.saved.game.id}:${match.saved.seed}`;
  const [kept, setKept] = useState<{ key: string | null; colors: EventColors }>();
  const stored = useMemo(() => parseColors(key && localStorage.getItem(key)), [key]);
  const colors = kept?.key === key ? kept.colors : stored;
  return [
    colors,
    (revisions, color) => {
      if (key === null) return;
      const next = withColor(colors, revisions, color);
      setKept({ key, colors: next });
      if (next.size === 0) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(Object.fromEntries(next)));
    },
  ];
}

/** The moves that are selected. Another match starts without any. */
export function useSelection(
  match: object,
): [ReadonlySet<number>, (revisions: ReadonlySet<number>) => void] {
  const [kept, setKept] = useState<{ match: object; revisions: ReadonlySet<number> }>();
  return [
    kept?.match === match ? kept.revisions : NOTHING,
    (revisions) => {
      setKept({ match, revisions });
    },
  ];
}

const NOTHING: ReadonlySet<number> = new Set();

/** A place on the color wheel: the hue in degrees, and how far it is from the white middle, 0 to 1. */
export interface WheelPlace {
  readonly hue: number;
  readonly strength: number;
}

/** The darkest part of a full color on the wheel. `--wheel` in the theme has the same colors. */
const DARKEST = 0.1;

export function colorAt({ hue, strength }: WheelPlace): string {
  const part = (offset: number) => {
    const at = (offset + hue / 60) % 6;
    const full = Math.min(1, Math.max(0, Math.abs(at - 3) - 1));
    const value = 1 - strength * (1 - DARKEST) * (1 - full);
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(0)}${part(4)}${part(2)}`;
}

export function wheelPlaceOf(color: string): WheelPlace | null {
  if (!HEX.test(color)) return null;
  const [red = 0, green = 0, blue = 0] = [1, 3, 5].map(
    (at) => Number.parseInt(color.slice(at, at + 2), 16) / 255,
  );
  const [high, low] = [Math.max(red, green, blue), Math.min(red, green, blue)];
  const range = high - low;
  if (range === 0) return { hue: 0, strength: 0 };
  const sixth =
    high === red
      ? (green - blue) / range
      : high === green
        ? 2 + (blue - red) / range
        : 4 + (red - green) / range;
  return { hue: (sixth * 60 + 360) % 360, strength: Math.min(1, (1 - low) / (1 - DARKEST)) };
}
