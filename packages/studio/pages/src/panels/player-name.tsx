import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { createContext, use, useMemo, type ReactNode } from 'react';
import { getPlayerName } from './players.js';

/** As many as the theme has. A color never comes twice, so more players share the quiet one. */
const COLORS = 8;

/** The color of a player in the log, in the timeline and in the graphs. */
export const colorOf = (seat: number): string =>
  seat >= 0 && seat < COLORS ? `var(--seat-${seat + 1})` : 'var(--quiet)';

interface NamedPlayer {
  readonly name: string;
  readonly color: string;
}

const PlayersContext = createContext<ReadonlyMap<string, NamedPlayer>>(new Map());

/** Gives what is inside the names and the colors of the players of a match, by their IDs. */
export function NamedPlayers({
  settings,
  match,
  children,
}: {
  settings: MatchSettings;
  match: MatchReport | null;
  children: ReactNode;
}) {
  // A report comes with each move, and the names stay the same.
  const names = JSON.stringify(
    match?.saved.players.map((id) => [id, getPlayerName(settings, match, id)]) ?? [],
  );
  const players = useMemo(
    () =>
      new Map(
        (JSON.parse(names) as [string, string][]).map(([id, name], seat) => [
          id,
          { name, color: colorOf(seat) },
        ]),
      ),
    [names],
  );
  return <PlayersContext value={players}>{children}</PlayersContext>;
}

/** The player with an ID, or `undefined` when it is not one. */
export function usePlayers(): (id: unknown) => NamedPlayer | undefined {
  const players = use(PlayersContext);
  return (id) => (typeof id === 'string' ? players.get(id) : undefined);
}

/** The name of a player in their color. */
export function PlayerName({ id }: { id: string }) {
  const player = usePlayers()(id);
  return (
    <span className="player-name" style={{ color: player?.color }} title={id}>
      {player?.name ?? id}
    </span>
  );
}
