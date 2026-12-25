import {
  LogOut,
  PanelRightClose,
  PanelRightOpen,
  Pause,
  Play,
  RotateCcw,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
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
  onRestart,
  isCollapsed,
  onCollapse,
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
  onRestart: () => void;
  /** Shows only the basic commands, as icons. */
  isCollapsed: boolean;
  onCollapse: () => void;
}) {
  const isReplay = match?.replay != null;
  const isPaused = match?.isPaused ?? false;
  return (
    <div className="toolbar" role="toolbar" aria-label="Match">
      <ToolButton
        icon={isCollapsed ? PanelRightOpen : PanelRightClose}
        name={isCollapsed ? 'Show the tools' : 'Hide the tools'}
        isCollapsed
        onClick={onCollapse}
      />
      {!isReplay && (
        <>
          <ToolButton
            icon={Undo2}
            name="Undo"
            isCollapsed={isCollapsed}
            disabled={!match || match.undoableSteps === 0}
            onClick={() => {
              connection.undo();
            }}
          />
          <ToolButton
            icon={isPaused ? Play : Pause}
            name="Pause"
            isCollapsed={isCollapsed}
            aria-pressed={isPaused}
            disabled={!match}
            hint="Stops the computer players and the time limits"
            onClick={() => {
              connection.setPaused(!isPaused);
            }}
          />
          <ToolButton
            icon={RotateCcw}
            name="Restart"
            isCollapsed={isCollapsed}
            onClick={onRestart}
          />
        </>
      )}
      <ToolButton
        icon={LogOut}
        name={isReplay ? 'Close replay' : 'Leave match'}
        isCollapsed={isCollapsed}
        onClick={() => {
          connection.leave();
        }}
      />
      {!isCollapsed && (
        <>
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
        </>
      )}
    </div>
  );
}

/** A button with an icon and its name. Only the icon shows when the tools are collapsed. */
function ToolButton({
  icon: Icon,
  name,
  hint,
  isCollapsed,
  ...rest
}: {
  icon: LucideIcon;
  name: string;
  /** What it does, when the name does not say it. */
  hint?: string;
  isCollapsed: boolean;
  disabled?: boolean;
  'aria-pressed'?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={isCollapsed ? 'tool icon-only' : 'tool'}
      aria-label={name}
      title={hint === undefined ? name : `${name}: ${hint}`}
      {...rest}
    >
      <Icon aria-hidden size={18} />
      {!isCollapsed && name}
    </button>
  );
}
