export interface Size {
  readonly width: number;
  readonly height: number;
}

/**
 * The screen that the preview shows, as text that an address or a storage can keep: a size in pixels
 * such as `402x874`, an aspect ratio such as `16:9`, or empty for the whole window.
 */
export type Screen = string;

export const DEFAULT_SCREEN: Screen = '';

/** A screen that many people have. */
export interface Device extends Size {
  readonly name: string;
}

/** Popular screens, upright as people hold them. The sizes are those that a page sees. */
export const DEVICES: readonly { readonly kind: string; readonly devices: readonly Device[] }[] = [
  {
    kind: 'Phones',
    devices: [
      { name: 'iPhone', width: 402, height: 874 },
      { name: 'iPhone Pro Max', width: 440, height: 956 },
      { name: 'iPhone SE', width: 375, height: 667 },
      { name: 'Android', width: 412, height: 915 },
      { name: 'Smallest', width: 320, height: 568 },
    ],
  },
  {
    kind: 'Tablets',
    devices: [
      { name: 'iPad', width: 820, height: 1180 },
      { name: 'iPad mini', width: 744, height: 1133 },
      { name: 'iPad Pro 13″', width: 1032, height: 1376 },
    ],
  },
  {
    kind: 'Computers',
    devices: [
      { name: 'Laptop', width: 1440, height: 900 },
      { name: 'Full HD', width: 1920, height: 1080 },
    ],
  },
];

export const RATIOS: readonly Screen[] = ['1:1', '4:3', '3:2', '16:10', '16:9', '21:9'];

/** The largest number that means a part of a ratio, and the limits of a size in pixels. */
const LARGEST_PART = 100;
const SMALLEST = 200;
const LARGEST = 8000;

/** What two numbers mean: small ones are a ratio, and large ones pixels. `null` for neither. */
export function toScreen(width: number, height: number): Screen | null {
  const both = [width, height];
  if (both.every((part) => part > 0 && part <= LARGEST_PART)) return `${width}:${height}`;
  const isSize = both.every(
    (part) => Number.isInteger(part) && part >= SMALLEST && part <= LARGEST,
  );
  return isSize ? `${width}x${height}` : null;
}

/** The two numbers of a screen, or `null` for the whole window. */
export function readScreen(screen: Screen): (Size & { readonly isRatio: boolean }) | null {
  const [, width, sign, height] = /^(\d+(?:\.\d+)?)([x:])(\d+(?:\.\d+)?)$/.exec(screen) ?? [];
  if (width === undefined || height === undefined) return null;
  const size = { width: Number(width), height: Number(height) };
  // It can come from a storage that somebody changed.
  if (toScreen(size.width, size.height) !== screen) return null;
  return { ...size, isRatio: sign === ':' };
}

/** The same screen, turned by a quarter. */
export function turnScreen(screen: Screen): Screen {
  const read = readScreen(screen);
  return read === null ? screen : (toScreen(read.height, read.width) ?? screen);
}

const deviceOf = (screen: Screen) =>
  DEVICES.flatMap(({ devices }) => devices).find(
    ({ width, height }) => screen === `${width}x${height}` || screen === `${height}x${width}`,
  );

/** Whether a device is on the screen, upright or turned. */
export const isDevice = (screen: Screen, device: Device): boolean => deviceOf(screen) === device;

/** Such as `iPhone, sideways`, `500 × 700` or `16:9`. */
export function nameOfScreen(screen: Screen): string {
  const read = readScreen(screen);
  if (read === null) return 'Whole window';
  if (read.isRatio) return screen;
  const device = deviceOf(screen);
  if (!device) return `${read.width} × ${read.height}`;
  if (device.width === read.width) return device.name;
  return `${device.name}, ${device.width < device.height ? 'sideways' : 'upright'}`;
}

/**
 * How large the page of the game is, and how much smaller it must appear to fit into the available
 * space. A ratio takes the largest part of the space. `null` fills all of it.
 */
export function placeScreen(
  screen: Screen,
  space: Size,
): (Size & { readonly scale: number }) | null {
  const read = readScreen(screen);
  if (read === null) return null;
  const { width, height, isRatio } = read;
  const fit = Math.min(space.width / width, space.height / height);
  if (!isRatio) return { width, height, scale: Math.min(1, fit) };
  return { width: Math.floor(width * fit), height: Math.floor(height * fit), scale: 1 };
}
