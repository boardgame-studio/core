import type { PlayerId } from '@boardgame-studio/game-sdk';

/**
 * One change to a match. The entry at index 0 created revision 1, and so on.
 *
 * It contains secrets. Filter its events for each player with `getPlayerEvents`.
 */
export interface HistoryEntry<Command, Event> {
  readonly kind: 'command';
  readonly revision: number;
  readonly playerId: PlayerId;
  readonly commandId?: string;
  readonly command: Command;
  readonly events: readonly Event[];
}
