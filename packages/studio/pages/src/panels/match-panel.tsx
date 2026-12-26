import type { GameInfo, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getPlayerName } from './players.js';

/** Each option of the match on its own line, so that long options are never cut off. */
function OptionList({ options }: { options: unknown }) {
  const entries =
    typeof options === 'object' && options !== null && !Array.isArray(options)
      ? Object.entries(options)
      : [];
  if (entries.length === 0) return null;
  return (
    <table className="options">
      <caption>Options</caption>
      <tbody>
        {entries.map(([name, value]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            <td>
              <code>{typeof value === 'string' ? value : JSON.stringify(value)}</code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Says who plays, whose turn it is, and how the match ended. */
export function MatchPanel({
  bots,
  settings,
  match,
}: {
  bots: GameInfo['bots'];
  settings: MatchSettings;
  match: MatchReport;
}) {
  const { saved, revision, activePlayers, result } = match;
  const getName = (id: string) => getPlayerName(settings, match, id);
  const getBotName = (id: string) => bots.find((bot) => bot.id === id)?.name ?? id;
  const winners = result?.winners.map(getName) ?? [];
  return (
    <div className="match-panel">
      <p role="status">
        {result === null
          ? `Move ${revision + 1}: ${activePlayers.map(getName).join(', ')}`
          : `Over after ${revision} moves. ${winners.length === 0 ? 'Nobody wins' : `Winner: ${winners.join(', ')}`}`}
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">Player</th>
            <th scope="col">Played by</th>
          </tr>
        </thead>
        <tbody>
          {settings.seats.map(({ name, bot }, index) => {
            const isActive = activePlayers.includes(saved.players[index] ?? '');
            return (
              <tr key={index} className={isActive ? 'active' : undefined}>
                <th scope="row">{name}</th>
                <td>{bot === null ? 'Person' : `Computer: ${getBotName(bot)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <dl>
        <dt>Seed</dt>
        <dd>{settings.seed}</dd>
      </dl>
      <OptionList options={saved.options} />
    </div>
  );
}
