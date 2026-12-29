import { useMemo, useState, type CSSProperties } from 'react';
import { typeOf } from './search.js';
import type { TimelineEntry } from './timeline.js';

/** The suggested colors, by their names in the theme. They differ from those of the first players. */
export const SUGGESTED = [
  { color: 'pick-1', name: 'Yellow' },
  { color: 'pick-2', name: 'Cyan' },
  { color: 'pick-3', name: 'Violet' },
  { color: 'pick-4', name: 'Lime' },
  { color: 'pick-5', name: 'Red' },
  { color: 'pick-6', name: 'White' },
] as const;

/** The colors of types of commands and events: a suggested one, or six hex digits. */
export type TypeColors = ReadonlyMap<string, string>;

/** The colors of each move that has some, by revision: of its command, and of what followed. */
export type MoveColors = ReadonlyMap<number, readonly string[]>;

const HEX = /^#[\da-f]{6}$/;
const isColor = (value: unknown): value is string =>
  typeof value === 'string' && (HEX.test(value) || SUGGESTED.some(({ color }) => color === value));

export const cssOf = (color: string): string => (HEX.test(color) ? color : `var(--${color})`);

/** Where the color of the player is in a move with colors, in percent: in the middle of them. */
export const PLAYER_BAND = [40, 60] as const;

/** Where the colors of a move are, in percent. They share evenly what the player leaves. */
export function bandsOf(
  colors: readonly string[],
): { readonly color: string; readonly from: number; readonly to: number }[] {
  const [start, end] = PLAYER_BAND;
  const part = (100 - (end - start)) / colors.length;
  return colors.flatMap((color, at) => {
    const [from, to] = [at * part, (at + 1) * part];
    return [
      { color, from, to: Math.min(to, start) },
      { color, from: Math.max(from, start) + end - start, to: to + end - start },
    ].filter((band) => band.from < band.to);
  });
}

/** The colors of the bar beside a move in a list: those of its types around the player's. */
export function styleOf(player: string | undefined, colors: readonly string[] = []): CSSProperties {
  const bands = [
    ...bandsOf(colors).map(({ color, from, to }) => ({ css: cssOf(color), from, to })),
    { css: 'var(--mover, transparent)', from: PLAYER_BAND[0], to: PLAYER_BAND[1] },
  ].sort((one, other) => one.from - other.from);
  return {
    '--mover': player,
    ...(colors.length > 0 && {
      '--types': bands.map(({ css, from, to }) => `${css} ${from}% ${to}%`).join(', '),
    }),
  } as CSSProperties;
}

/** Reads what the browser kept. What is not a color of a type is left out. */
export function parseColors(text: string | null): TypeColors {
  try {
    const kept: unknown = JSON.parse(text ?? '{}');
    if (typeof kept !== 'object' || kept === null || Array.isArray(kept)) return new Map();
    return new Map(
      Object.entries(kept).flatMap(([type, color]) =>
        isColor(color) ? [[type, color] as const] : [],
      ),
    );
  } catch {
    return new Map();
  }
}

/** The colors after a type got one, or lost it with `null`. */
export function withColor(colors: TypeColors, type: string, color: string | null): TypeColors {
  const next = new Map(colors);
  if (color === null) next.delete(type);
  else next.set(type, color);
  return next;
}

/** Which colors each move has. A color that two of its types share counts once. */
export function colorMoves(entries: readonly TimelineEntry[], colors: TypeColors): MoveColors {
  if (colors.size === 0) return new Map();
  return new Map(
    entries.flatMap(({ revision, command, events }) => {
      const own = [command, ...events.map(({ value }) => value)].flatMap(
        (value) => colors.get(typeOf(value) ?? '') ?? [],
      );
      return own.length === 0 ? [] : [[revision, [...new Set(own)]] as const];
    }),
  );
}

/** The colors for all matches of a game. Only this browser keeps them, in its local storage. */
export function useTypeColors(
  game: string | null,
): [TypeColors, (type: string, color: string | null) => void] {
  const key = game && `bgs:type-colors:${game}`;
  const [kept, setKept] = useState<{ key: string | null; colors: TypeColors }>();
  const stored = useMemo(() => parseColors(key && localStorage.getItem(key)), [key]);
  const colors = kept?.key === key ? kept.colors : stored;
  return [
    colors,
    (type, color) => {
      if (key === null) return;
      const next = withColor(colors, type, color);
      setKept({ key, colors: next });
      if (next.size === 0) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(Object.fromEntries(next)));
    },
  ];
}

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
