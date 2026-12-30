import type { ReactNode } from 'react';
import { cn } from './cn.js';

/** Each place has its own logo: the website is for playing, the Studio for making games. */
export type Brand = 'games' | 'studio';

const meeple = (
  <path
    transform="translate(10.9 19.55) scale(1.342)"
    d="M12 1c2.7 0 4.5 1.9 4.5 4.3 0 1-.3 1.8-.8 2.5C19 9 24.5 11.7 24.5 14.5c0 1.7-2.2 1.7-5.7 1.7.8 2 3.7 5.3 3.7 7.5 0 1-.6 1.3-1.5 1.3h-5.2c-.8 0-1.1-.4-1.5-1L12 20.2 9.7 24c-.4.6-.7 1-1.5 1H3c-.9 0-1.5-.3-1.5-1.3 0-2.2 2.9-5.5 3.7-7.5C1.7 16.2-.5 16.2-.5 14.5-.5 11.7 5 9 8.3 7.8 7.8 7.1 7.5 6.3 7.5 5.3 7.5 2.9 9.3 1 12 1Z"
  />
);
const die = [
  [17.24, 27.24],
  [36.76, 27.24],
  [27, 37],
  [17.24, 46.76],
  [36.76, 46.76],
].map(([x, y]) => <circle key={`${x} ${y}`} cx={x} cy={y} r="4.03" />);
const spade = (
  <path
    transform="translate(27 37) scale(1.22)"
    d="M0-12C4-6 11-3 11 3A5.3 5.3 0 0 1 2 6.5C2 8.5 3 10.5 5 11.5H-5C-3 10.5-2 8.5-2 6.5A5.3 5.3 0 0 1-11 3C-11-3-4-6 0-12Z"
  />
);
const pencil = (
  <path
    transform="translate(27 37) rotate(45) scale(1.22)"
    d="M-4.6-11.5A2.5 2.5 0 0 1-2.1-14H2.1A2.5 2.5 0 0 1 4.6-11.5V-9H-4.6ZM-4.6-6.8H4.6V5H-4.6ZM-4.6 7.2H4.6L1.2 14Q0 16-1.2 14Z"
  />
);
const chart = (
  <>
    <rect x="12.97" y="39.44" width="7.32" height="10.37" rx="1.83" />
    <rect x="23.34" y="32.12" width="7.32" height="17.69" rx="1.83" />
    <rect x="33.71" y="24.19" width="7.32" height="25.62" rx="1.83" />
  </>
);
const code = (
  <path className="logo-line" d="M21.5 27.85 13.6 37l7.9 9.15M32.5 27.85 40.4 37l-7.9 9.15" />
);

/** The cards of a logo, the front one first. Their colors are in `theme.css`. */
const CARDS: Record<Brand, readonly [ReactNode, ReactNode, ReactNode]> = {
  games: [meeple, die, spade],
  studio: [pencil, chart, code],
};

/**
 * Three cards with the things of the place on them. While something loads, the front card goes to the
 * back, again and again. The gaps have the color of the page: elsewhere, set `--logo-gap`.
 */
export function Logo({
  brand,
  size = 36,
  isLoading = false,
  isPlain = false,
}: {
  brand: Brand;
  size?: number;
  isLoading?: boolean;
  /** Without color. The front card is the brightest, whichever it is. */
  isPlain?: boolean;
}) {
  return (
    <span
      aria-hidden
      className={cn('logo', `logo-${brand}`, isLoading && 'is-loading', isPlain && 'is-plain')}
      style={{ width: size, height: size }}
    >
      {CARDS[brand].map((symbol, place) => (
        <svg key={place} viewBox="0 0 64 64">
          <rect className="logo-card" x="4" y="14" width="46" height="46" rx="10" />
          <g className="logo-symbol">{symbol}</g>
        </svg>
      ))}
    </span>
  );
}
