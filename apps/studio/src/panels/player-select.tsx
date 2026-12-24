import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getPlayerName } from './players.js';

/** Chooses one of `players`, by default of all in the match. */
export function PlayerSelect({
  label,
  settings,
  match,
  players = match.saved.players,
  value,
  onChange,
}: {
  label: string;
  settings: MatchSettings;
  match: MatchReport;
  players?: readonly string[];
  value: string;
  onChange: (player: string) => void;
}) {
  return (
    <label className="player-select">
      {label}{' '}
      <select
        value={value}
        onChange={({ target }) => {
          onChange(target.value);
        }}
      >
        {players.map((id) => (
          <option key={id} value={id}>
            {getPlayerName(settings, match, id)}
          </option>
        ))}
      </select>
    </label>
  );
}
