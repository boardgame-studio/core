import type { PlayerId } from '@boardgame-studio/game-sdk';

const NAMES = ['ana', 'boris', 'ceca', 'dejan', 'ema', 'filip', 'goran', 'hana'];

/** Returns names for a test match: `ana`, `boris`, `ceca`, and so on. */
export function testPlayers(count: number): PlayerId[] {
  return Array.from({ length: count }, (_item, seat) => NAMES[seat] ?? `player-${seat + 1}`);
}
