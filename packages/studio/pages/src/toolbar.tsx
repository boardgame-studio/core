import { LogOut, Pause, Play, RotateCcw, Undo2 } from 'lucide-react';
import { AidaIcon } from '@boardgame-studio/design-system/aida';
import type { GameInfo, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { ScreenChoice } from './game/screen-choice.js';
import type { Screen } from './game/screens.js';
import { AboutMatch } from './panels/about-match.js';
import { getPlayerName } from './panels/players.js';
import { RendererSelect } from './setup/renderer-select.js';
import { Select } from './select.js';
import { ToolButton } from './tool-button.js';

/** What the designer can do with a match. A host leaves out what a match does not allow. */
export interface MatchControls {
  readonly undo?: () => void;
  readonly setPaused?: (isPaused: boolean) => void;
  readonly restart?: () => void;
  /** Opens AIDA, to talk about the match at this move. */
  readonly askAgent?: () => void;
  /** Leaves the match, or closes the replay. */
  readonly leave: () => void;
  /** Keeps the picture of one player. With `null`, it follows the turns. */
  readonly setViewer?: (viewer: string | null) => void;
  readonly setRenderer: (renderer: string | null) => void;
}

interface Options {
  controls: MatchControls;
  game: Pick<GameInfo, 'bots' | 'renderers'> | null;
  /** The chosen renderer, or `null` for the default. */
  renderer: string | null;
  settings: MatchSettings;
  match: MatchReport | null;
  /** The player whose picture stays on the screen, or `null`. */
  viewer: string | null;
  screen: Screen;
  onScreen: (screen: Screen) => void;
}

/** Controls the match and its picture. */
export function Toolbar({
  isCollapsed,
  hasScreens = true,
  ...options
}: Options & {
  /** Shows only the basic commands, as icons. */
  isCollapsed: boolean;
  /** Without them, the game has the screen that it is on. */
  hasScreens?: boolean;
}) {
  const { controls, match } = options;
  const isReplay = match?.replay != null;
  const isPaused = match?.isPaused ?? false;
  const { setPaused } = controls;
  return (
    <div className="toolbar" role="toolbar" aria-label="Match">
      {!isReplay && controls.undo && (
        <ToolButton
          icon={Undo2}
          name="Undo"
          isCollapsed={isCollapsed}
          disabled={!match || match.undoableSteps === 0}
          onClick={controls.undo}
        />
      )}
      {!isReplay && setPaused && (
        <ToolButton
          icon={isPaused ? Play : Pause}
          name="Pause"
          isCollapsed={isCollapsed}
          aria-pressed={isPaused}
          disabled={match?.result !== null}
          hint="Stops the computer players and the time limits"
          onClick={() => {
            setPaused(!isPaused);
          }}
        />
      )}
      {!isReplay && controls.restart && (
        <ToolButton
          icon={RotateCcw}
          name="Restart"
          isCollapsed={isCollapsed}
          onClick={controls.restart}
        />
      )}
      {controls.askAgent && (
        <ToolButton
          icon={AidaIcon}
          name="Ask AIDA"
          isCollapsed={isCollapsed}
          hint="Opens AIDA, the AI Design Assistant, with this match"
          onClick={controls.askAgent}
        />
      )}
      <ToolButton
        icon={LogOut}
        name={isReplay ? 'Close replay' : 'Leave match'}
        {...(!isReplay && { look: 'danger' as const })}
        isCollapsed={isCollapsed}
        onClick={controls.leave}
      />
      {isCollapsed && hasScreens && (
        <ScreenChoice screen={options.screen} onChange={options.onScreen} isCollapsed />
      )}
      {!isCollapsed && <MatchOptions {...options} />}
    </div>
  );
}

/** Chooses the picture of the match, and says what it was started with. */
export function MatchOptions({
  controls: { setViewer, setRenderer },
  game,
  renderer,
  settings,
  match,
  viewer,
  screen,
  onScreen,
}: Options) {
  const isReplay = match?.replay != null;
  return (
    <>
      {match && <AboutMatch bots={game?.bots ?? []} settings={settings} match={match} />}
      {setViewer && match && (
        <label>
          Show as{' '}
          <Select
            label="Show as"
            value={viewer ?? (isReplay ? match.viewer : '')}
            options={[
              ...(isReplay ? [] : [{ value: '', label: 'Person at turn' }]),
              ...Object.keys(match.views).map((id) => ({
                value: id,
                label: getPlayerName(settings, match, id),
              })),
            ]}
            onChange={(next) => {
              setViewer(next === '' ? null : next);
            }}
          />
        </label>
      )}
      {game && <RendererSelect game={game} value={renderer} onChange={setRenderer} />}
      <label>
        Screen <ScreenChoice screen={screen} onChange={onScreen} />
      </label>
    </>
  );
}
