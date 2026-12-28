import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { createContext, use, useMemo, type ReactNode } from 'react';
import { getPlayerName } from './players.js';

/** As many as the theme has. A color never comes twice, so more players share the quiet one. */
const COLORS = 8;

/** The color of a seat in the bar at the top, in the log, in the timeline and in the graphs. */
const colorOf = (seat: number): string =>
  seat >= 0 && seat < COLORS ? `var(--seat-${seat + 1})` : 'var(--quiet)';

/** How light a color must be for a text of 4.5:1 on the tools. */
const LIGHT_ENOUGH = 0.235;

/**
 * The color of a player: that of their pieces when the game has them, or else that of the seat. A dark
 * one gets lighter, so that a name can have it.
 */
export function playerColor(seat: number, pieces?: string): string {
  if (pieces === undefined || !/^#[\da-f]{6}$/i.test(pieces)) return colorOf(seat);
  let parts = [1, 3, 5].map((at) => Number.parseInt(pieces.slice(at, at + 2), 16) / 255);
  const light = () => {
    const [red = 0, green = 0, blue = 0] = parts.map((part) =>
      part <= 0.040_45 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  while (light() < LIGHT_ENOUGH) parts = parts.map((part) => part + (1 - part) * 0.05);
  return `#${parts
    .map((part) =>
      Math.round(part * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** The colors of the pieces of the players, by their IDs. */
export type PieceColors = Readonly<Record<string, { readonly value: string } | undefined>>;

interface NamedPlayer {
  readonly name: string;
  readonly color: string;
}

const PlayersContext = createContext<ReadonlyMap<string, NamedPlayer>>(new Map());

/** Gives what is inside the names and the colors of the players of a match, by their IDs. */
export function NamedPlayers({
  settings,
  match,
  pieces,
  children,
}: {
  settings: MatchSettings;
  match: MatchReport | null;
  pieces?: PieceColors | undefined;
  children: ReactNode;
}) {
  // A report comes with each move, and the names stay the same.
  const names = JSON.stringify(
    match?.saved.players.map((id, seat) => [
      id,
      { name: getPlayerName(settings, match, id), color: playerColor(seat, pieces?.[id]?.value) },
    ]) ?? [],
  );
  const players = useMemo(() => new Map(JSON.parse(names) as [string, NamedPlayer][]), [names]);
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
