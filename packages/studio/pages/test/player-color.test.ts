import { expect, it } from 'vitest';
import { playerColor } from '../src/panels/player-name.js';

it('gives a player the color of the seat, or a readable one of their pieces', () => {
  expect(playerColor(1)).toBe('var(--seat-2)');
  expect(playerColor(8)).toBe('var(--quiet)');
  expect(playerColor(0, '#ffcc00')).toBe('#ffcc00');
  // A dark one gets lighter, and stays blue.
  const [red = 0, , blue = 0] = [1, 3, 5].map((at) =>
    Number.parseInt(playerColor(0, '#10206a').slice(at, at + 2), 16),
  );
  expect(blue).toBeGreaterThan(red);
  expect(blue).toBeGreaterThan(0x6a);
  expect(playerColor(0, 'red')).toBe('var(--seat-1)');
});
