import { SPECTATOR_ID } from '@boardgame-studio/sdk';
import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';

/** Returns the name of the seat, which says more to a person than the ID. */
export function getPlayerName(settings: MatchSettings, match: MatchReport, id: string): string {
  if (id === SPECTATOR_ID) return 'Spectator';
  return settings.seats[match.saved.players.indexOf(id)]?.name ?? id;
}
