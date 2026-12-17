import type { MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { getPlayerName } from './players.js';

/** Says who plays, whose turn it is, and how the match ended. */
export function MatchPanel({ settings, match }: { settings: MatchSettings; match: MatchReport }) {
  const { saved, revision, activePlayers, result } = match;
  const getName = (id: string) => getPlayerName(settings, match, id);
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
          {settings.seats.map(({ name, agent }, index) => {
            const isActive = activePlayers.includes(saved.players[index] ?? '');
            return (
              <tr key={index} className={isActive ? 'active' : undefined}>
                <th scope="row">{name}</th>
                <td>{agent === null ? 'Person' : `Computer: ${agent}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <dl>
        <dt>Seed</dt>
        <dd>{settings.seed}</dd>
        <dt>Options</dt>
        <dd>
          <code>{JSON.stringify(saved.options)}</code>
        </dd>
      </dl>
    </div>
  );
}
