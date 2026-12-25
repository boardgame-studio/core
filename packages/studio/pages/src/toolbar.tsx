import type { GameInfo, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import type { GameConnection } from './game/game-connection.js';
import { SCREENS } from './game/screens.js';
import { getPlayerName } from './panels/players.js';
import { RendererSelect } from './setup/renderer-select.js';

/** Controls the match and its picture. */
export function Toolbar({
  connection,
  game,
  renderer,
  settings,
  match,
  viewer,
  screen,
  onScreen,
}: {
  connection: GameConnection;
  game: GameInfo | null;
  /** The chosen renderer, or `null` for the default. */
  renderer: string | null;
  settings: MatchSettings;
  match: MatchReport | null;
  /** The player whose picture stays on the screen, or `null`. */
  viewer: string | null;
  screen: string;
  onScreen: (screen: string) => void;
}) {
  const isReplay = match?.replay != null;
  return (
    <div className="toolbar" role="toolbar" aria-label="Match">
      {!isReplay && (
        <button
          type="button"
          onClick={() => {
            connection.start(settings);
          }}
        >
          Restart
        </button>
      )}
      <button
        type="button"
        onClick={() => {
          connection.leave();
        }}
      >
        {isReplay ? 'Close replay' : 'Leave match'}
      </button>
      {!isReplay && (
        <>
          <button
            type="button"
            disabled={!match || match.undoableSteps === 0}
            onClick={() => {
              connection.undo();
            }}
          >
            Undo
          </button>
          <button
            type="button"
            aria-pressed={match?.isPaused ?? false}
            disabled={!match}
            title="Stops the computer players and the time limits"
            onClick={() => {
              connection.setPaused(!match?.isPaused);
            }}
          >
            Pause
          </button>
        </>
      )}
      {match && (
        <label>
          Show as{' '}
          <select
            value={viewer ?? (isReplay ? match.viewer : '')}
            onChange={({ target }) => {
              connection.setViewer(target.value === '' ? null : target.value);
            }}
          >
            {!isReplay && <option value="">Person at turn</option>}
            {Object.keys(match.views).map((id) => (
              <option key={id} value={id}>
                {getPlayerName(settings, match, id)}
              </option>
            ))}
          </select>
        </label>
      )}
      {game && (
        <RendererSelect
          game={game}
          value={renderer}
          onChange={(next) => {
            connection.setRenderer(next);
          }}
        />
      )}
      <label>
        Screen{' '}
        <select
          value={screen}
          onChange={({ target }) => {
            onScreen(target.value);
          }}
        >
          {Object.keys(SCREENS).map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
    </div>
  );
}
