import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getPlayerName } from './players.js';

/** Chooses one player of the match. */
export function PlayerSelect({
  label,
  settings,
  match,
  value,
  onChange,
}: {
  label: string;
  settings: MatchSettings;
  match: MatchReport;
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
        {match.saved.players.map((id) => (
          <option key={id} value={id}>
            {getPlayerName(settings, match, id)}
          </option>
        ))}
      </select>
    </label>
  );
}
