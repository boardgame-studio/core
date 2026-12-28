import type {
  CommandProblem,
  GameInfo,
  MatchReport,
  MatchSettings,
} from '@boardgame-studio/studio-protocol';
import { Tabs } from 'radix-ui';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import type { Playback } from './game/playback.js';
import { AnalysisPanel, type AnalysisState } from './panels/analysis-panel.js';
import { CommandPanel } from './panels/command-panel.js';
import { LogPanel } from './panels/log-panel.js';
import { MatchPanel } from './panels/match-panel.js';
import { ReplayBar } from './panels/replay-bar.js';
import { StatePanel } from './panels/state-panel.js';
import { TimelinePanel } from './panels/timeline-panel.js';
import { ViewPanel } from './panels/view-panel.js';
import { ShownMatchContext, SidePanel } from './side-panel.js';
import { ToolButton } from './tool-button.js';
import { Toolbar, type MatchControls } from './toolbar.js';

/** What the designer can do beside the game: with a running match, or with a replay. */
export interface ToolControls extends MatchControls {
  /** Shows a move in a replay. A running match first becomes a replay. */
  readonly openMove: (revision: number) => void;
  readonly setPlaying: (isPlaying: boolean) => void;
  readonly setSpeed: (speed: number) => void;
  /** Measures the replay. Without it, there is no tab `Analysis`. It must stay the same function. */
  readonly analyze?: () => void;
  /** Sends a command as any player. Gives why it was refused, or `null`. */
  readonly submit?: (player: string, command: unknown) => Promise<CommandProblem | null>;
}

/**
 * The tools beside a game: its controls, and tabs that show the whole match. The Studio and the pages
 * of the platform show the same ones. They start as icons, so that the game has the room, and stay open
 * for the rest of the match once the designer has opened them.
 */
export function MatchTools({
  settings,
  match,
  game,
  renderer,
  viewer,
  screen,
  onScreen,
  playback,
  controls,
  analysis = null,
  analytics = null,
  saves,
  shown,
  startsOpen = false,
  isInert = false,
}: {
  settings: MatchSettings;
  /** `null` until it has loaded. */
  match: MatchReport | null;
  game: Pick<GameInfo, 'bots' | 'renderers'> | null;
  /** The chosen renderer, or `null` for the default. */
  renderer: string | null;
  /** The player whose picture stays on the screen, or `null`. */
  viewer: string | null;
  /** One of `SCREENS`. */
  screen: string;
  onScreen: (screen: string) => void;
  playback: Playback;
  controls: ToolControls;
  /** What `analyze` found until now. */
  analysis?: AnalysisState | null;
  /** The JSON of `analytics.json` of the game, for the order of its numbers. */
  analytics?: unknown;
  /** The tab with the saved matches. */
  saves?: ReactNode;
  /** The match on the screen, as an object that stays the same. Without it, there is only one. */
  shown?: object;
  /** Whether they are open at once, such as after a click on a move in another page. */
  startsOpen?: boolean;
  isInert?: boolean;
}) {
  const replay = match?.replay ?? null;
  /**
   * The tab that the designer chose, for a running match or for a replay. Without a choice, a replay
   * starts with its timeline.
   */
  const [tab, setTab] = useState<{ readonly replay: boolean; readonly name: string } | null>(null);
  const shownTab = tab?.replay === Boolean(replay) ? tab.name : replay ? 'timeline' : 'match';
  const { submit, openMove, analyze } = controls;
  const [only] = useState({});
  return (
    <ShownMatchContext value={shown ?? only}>
      <SidePanel
        name="tools"
        side="right"
        label="the tools"
        className="side"
        foldsForMatch
        startsOpen={startsOpen}
        isInert={isInert}
      >
        {(isCollapsed, toggle) => (
          <aside aria-label="Tools">
            <Toolbar
              {...{
                controls,
                game,
                renderer,
                settings,
                match,
                viewer,
                screen,
                onScreen,
                isCollapsed,
              }}
            >
              <ToolButton
                icon={isCollapsed ? PanelRightOpen : PanelRightClose}
                name={isCollapsed ? 'Open the tools' : 'Fold the tools'}
                isCollapsed
                onClick={toggle}
              />
            </Toolbar>
            {match && replay && (
              <ReplayBar
                {...{ isCollapsed, match, replay, playback }}
                onShow={openMove}
                onPlay={controls.setPlaying}
                onSpeed={controls.setSpeed}
              />
            )}
            {!isCollapsed && (
              <Tabs.Root
                value={shownTab}
                onValueChange={(name) => {
                  setTab({ replay: Boolean(replay), name });
                }}
                className="tabs"
              >
                <Tabs.List aria-label="Tools" className="tab-list">
                  <Tabs.Trigger value="log">Log</Tabs.Trigger>
                  <Tabs.Trigger value="match">Match</Tabs.Trigger>
                  {!replay && submit && <Tabs.Trigger value="commands">Commands</Tabs.Trigger>}
                  <Tabs.Trigger value="timeline">Timeline</Tabs.Trigger>
                  {replay && analyze && <Tabs.Trigger value="analysis">Analysis</Tabs.Trigger>}
                  <Tabs.Trigger value="state">State</Tabs.Trigger>
                  <Tabs.Trigger value="view">Player view</Tabs.Trigger>
                  {saves !== undefined && <Tabs.Trigger value="saves">Saves</Tabs.Trigger>}
                </Tabs.List>
                {match && (
                  <>
                    <Tabs.Content value="log">
                      <LogPanel
                        settings={settings}
                        match={match}
                        onOpen={(revision) => {
                          if (!replay) setTab({ replay: true, name: 'log' });
                          openMove(revision);
                        }}
                      />
                    </Tabs.Content>
                    <Tabs.Content value="match">
                      <MatchPanel bots={game?.bots ?? []} settings={settings} match={match} />
                    </Tabs.Content>
                    {submit && (
                      <Tabs.Content value="commands">
                        <CommandPanel settings={settings} match={match} onSend={submit} />
                      </Tabs.Content>
                    )}
                    <Tabs.Content value="timeline">
                      <TimelinePanel
                        settings={settings}
                        match={match}
                        onShow={replay && openMove}
                      />
                    </Tabs.Content>
                    {replay && analyze && (
                      <Tabs.Content value="analysis">
                        <AnalysisPanel
                          {...{ settings, match, analysis, analytics }}
                          onAnalyze={analyze}
                          onShow={openMove}
                        />
                      </Tabs.Content>
                    )}
                    <Tabs.Content value="state">
                      <StatePanel match={match} />
                    </Tabs.Content>
                    <Tabs.Content value="view">
                      <ViewPanel settings={settings} match={match} />
                    </Tabs.Content>
                    <Tabs.Content value="saves">{saves}</Tabs.Content>
                  </>
                )}
              </Tabs.Root>
            )}
          </aside>
        )}
      </SidePanel>
    </ShownMatchContext>
  );
}
