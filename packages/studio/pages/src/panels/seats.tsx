import { assignColors, type PieceColor } from '@boardgame-studio/sdk';
import type { GameInfo, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { PlayerBar } from './player-bar.js';

/** Who plays, in the bar at the top: whose turn it is, and who waits. */
export function Seats({
  game,
  settings,
  match,
  onShow,
}: {
  game: GameInfo | null;
  settings: MatchSettings;
  match: MatchReport;
  /** Shows the game as a player sees it. */
  onShow?: (player: string) => void;
}) {
  const { activePlayers, result, saved, replay } = match;
  const people = settings.seats.filter(({ bot }) => bot === null).length;
  const colors = readColors(game, settings, match);
  const players = settings.seats.map(({ name, bot }, index) => {
    const id = saved.players[index] ?? '';
    const isActive = result === null && activePlayers.includes(id);
    const isWinner = result?.winners.includes(id) ?? false;
    const isPerson = bot === null && !replay;
    const isYou = isPerson && people === 1;
    const note = isActive
      ? isPerson
        ? 'Your turn'
        : 'Playing'
      : isWinner
        ? 'Winner'
        : bot !== null
          ? 'Bot'
          : isYou
            ? 'You'
            : result === null
              ? 'Waiting'
              : 'Played';
    return { id: id || String(index), name, note, color: colors[id], isActive, isWinner, isYou };
  });
  return <PlayerBar players={players} shown={match.viewer} onShow={onShow} />;
}

/** The colors as the game page gives them, also to the seats that chose none. */
export function readColors(
  game: GameInfo | null,
  { seats }: MatchSettings,
  { saved: { players } }: MatchReport,
): Readonly<Record<string, PieceColor>> {
  try {
    return assignColors(
      game?.colors ?? [],
      players,
      Object.fromEntries(players.map((id, index) => [id, seats[index]?.color])),
    );
  } catch {
    // The game says what is wrong with them.
    return {};
  }
}
