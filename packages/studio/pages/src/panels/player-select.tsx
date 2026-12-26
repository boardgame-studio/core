import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getPlayerName } from './players.js';
import { Select } from '../select.js';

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
      <Select
        label={label}
        value={value}
        options={players.map((id) => ({ value: id, label: getPlayerName(settings, match, id) }))}
        onChange={onChange}
      />
    </label>
  );
}
