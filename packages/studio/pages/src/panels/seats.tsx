import { assignColors, type PieceColor } from '@boardgame-studio/sdk';
import type { GameInfo, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';

/** Who plays, in the bar at the top: whose turn it is, and who waits. */
export function Seats({
  game,
  settings,
  match,
}: {
  game: GameInfo | null;
  settings: MatchSettings;
  match: MatchReport;
}) {
  const { activePlayers, result, saved, replay } = match;
  const people = settings.seats.filter(({ bot }) => bot === null).length;
  const colors = readColors(game, settings, match);
  return (
    <ul aria-label="Players" className="seats">
      {settings.seats.map(({ name, bot }, index) => {
        const id = saved.players[index] ?? '';
        const isActive = result === null && activePlayers.includes(id);
        const color = colors[id];
        const isPerson = bot === null && !replay;
        const note = isActive
          ? isPerson
            ? 'Your turn'
            : 'Playing'
          : result?.winners.includes(id)
            ? 'Winner'
            : bot !== null
              ? 'Bot'
              : isPerson && people === 1
                ? 'You'
                : result === null
                  ? 'Waiting'
                  : 'Played';
        return (
          <li key={index} aria-current={isActive ? 'step' : undefined}>
            <span aria-hidden className="avatar">
              {name.charAt(0).toUpperCase()}
            </span>
            <span className="who">
              <strong>
                {color && (
                  <>
                    <span aria-hidden className="color-dot" style={{ background: color.value }} />
                    <span className="only-read">{color.name}, </span>
                  </>
                )}
                {name}
              </strong>
              <span>{note}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** The colors as the game page gives them, also to the seats that chose none. */
function readColors(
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
