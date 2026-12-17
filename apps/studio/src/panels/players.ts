import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';

/** Returns the name of the seat, which says more to a person than the ID. */
export function getPlayerName(settings: MatchSettings, match: MatchReport, id: string): string {
  return settings.seats[match.saved.players.indexOf(id)]?.name ?? id;
}
