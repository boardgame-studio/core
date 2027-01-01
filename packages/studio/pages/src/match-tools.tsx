import type {
  CommandProblem,
  GameInfo,
  MatchReport,
  MatchSettings,
} from '@boardgame-studio/studio-protocol';
import { Tabs } from 'radix-ui';
import { useMemo, useState, type ReactNode } from 'react';
import type { Playback } from './game/playback.js';
import type { PlayedBuild } from './game/own-build.js';
import type { Screen } from './game/screens.js';
import { MatchStatus } from './panels/about-match.js';
import type { AnalysisState } from './panels/analysis.js';
import { CommandPanel } from './panels/command-panel.js';
import { LogPanel } from './panels/log-panel.js';
import { NamedPlayers, type PieceColors } from './panels/player-name.js';
import { ReplayDrawer, ReplaySection } from './panels/replay-drawer.js';
import { SearchBar } from './panels/search-bar.js';
import { findRevisions, fitSearch, useSearch } from './panels/search.js';
import { StatePanel } from './panels/state-panel.js';
import { TimelinePanel } from './panels/timeline-panel.js';
import { createTimeline } from './panels/timeline.js';
import { colorMoves, useTypeColors } from './panels/type-colors.js';
import { ViewPanel } from './panels/view-panel.js';
import { ShownMatchContext, SidePanel, useNarrow, usePhone } from './side-panel.js';
import { MatchOptions, Toolbar, type MatchControls } from './toolbar.js';

/** What the designer can do beside the game: with a running match, or with a replay. */
export interface ToolControls extends MatchControls {
  /** Shows a move in a replay. A running match first becomes a replay. */
  readonly openMove: (revision: number) => void;
  readonly setPlaying: (isPlaying: boolean) => void;
  readonly setSpeed: (speed: number) => void;
  /** Measures the replay. Without it, the drawer has no graphs. It must stay the same function. */
  readonly analyze?: () => void;
  /** Sends a command as any player. Gives why it was refused, or `null`. */
  readonly submit?: (player: string, command: unknown) => Promise<CommandProblem | null>;
}

/**
 * The tools around a game: beside it, its controls and tabs that show the whole match, and below it,
 * the drawer of a replay. The Studio and the pages of the platform show the same ones. They start
 * folded, so that the game has the room, and stay open for the rest of the match once the designer has
 * opened them. The page gives them their places: `side` and `drawer` in a grid (see `layout.css`). In a
 * narrow window, all of them are tabs of one panel, the `dock`, in the place of the drawer. A phone
 * has only a bar there, with the commands of the match or the controls of a replay.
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
  playedBuild = null,
  colors: pieces,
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
  /** What `useScreen` gives. */
  screen: Screen;
  onScreen: (screen: Screen) => void;
  playback: Playback;
  controls: ToolControls;
  /** What `analyze` found until now. */
  analysis?: AnalysisState | null;
  /** The JSON of `analytics.json` of the game, for the order of its numbers. */
  analytics?: unknown;
  /** The build that plays the replay, or that was tried for it. Without one, nothing is said. */
  playedBuild?: PlayedBuild | null;
  /** The colors of the pieces, by player, in a game that has them. */
  colors?: PieceColors | undefined;
  /** The tab with the saved matches. */
  saves?: ReactNode;
  /**
   * The match on the screen, as an object that stays the same. Without it, the page is only for one
   * match, and its address keeps the search.
   */
  shown?: object;
  /** Whether they are open at once, such as after a click on a move in another page. */
  startsOpen?: boolean;
  isInert?: boolean;
}) {
  const replay = match?.replay ?? null;
  /**
   * The tab that the designer chose, for a running match or for a replay. Without a choice, a replay
   * starts with its timeline, or in a narrow window with the moves.
   */
  const [tab, setTab] = useState<{ readonly replay: boolean; readonly name: string } | null>(null);
  const isNarrow = useNarrow();
  const isPhone = usePhone();
  const chosenTab = tab?.replay === Boolean(replay) ? tab.name : null;
  // Beside a wide game, the moves and the options have their own places.
  const hasTab = chosenTab !== null && (isNarrow || !['moves', 'options'].includes(chosenTab));
  const shownTab = hasTab ? chosenTab : !replay ? 'log' : isNarrow ? 'moves' : 'timeline';
  const { submit, openMove } = controls;
  const [only] = useState({});
  const place = shown ?? only;
  const [asked, setSearch] = useSearch(place, shown === undefined);
  const entries = useMemo(() => (match ? createTimeline(match) : []), [match]);
  const players = match?.saved.players;
  const search = useMemo(() => fitSearch(asked, players ?? [], entries), [asked, players, entries]);
  const log = match?.log;
  const hits = useMemo(() => findRevisions(entries, log ?? [], search), [entries, log, search]);
  const [typeColors, setColor] = useTypeColors(match?.saved.game.id ?? null);
  const colors = useMemo(() => colorMoves(entries, typeColors), [entries, typeColors]);
  const renderSearch = () =>
    match &&
    entries.length > 0 && (
      <SearchBar
        {...{ settings, match, entries, hits, search }}
        colors={typeColors}
        onSearch={setSearch}
        onColor={setColor}
        onShow={replay && openMove}
      />
    );
  const options = { controls, game, renderer, settings, match, viewer, screen, onScreen };
  const replayProps = match &&
    replay && {
      ...{ settings, match, replay, entries, hits, search, colors, playback, analysis, analytics },
      controls,
      playedBuild,
    };
  const triggers = (
    <>
      <Tabs.Trigger value="log">Log</Tabs.Trigger>
      {!replay && submit && <Tabs.Trigger value="commands">Commands</Tabs.Trigger>}
      <Tabs.Trigger value="timeline">Timeline</Tabs.Trigger>
      <Tabs.Trigger value="state">State</Tabs.Trigger>
      <Tabs.Trigger value="view">Player view</Tabs.Trigger>
      {saves !== undefined && <Tabs.Trigger value="saves">Saves</Tabs.Trigger>}
    </>
  );
  const contents = match && (
    <>
      <Tabs.Content value="log">
        {renderSearch()}
        <LogPanel
          {...{ settings, match, hits, search, colors }}
          onOpen={(revision) => {
            if (!replay) setTab({ replay: true, name: 'log' });
            openMove(revision);
          }}
        />
      </Tabs.Content>
      {submit && (
        <Tabs.Content value="commands">
          <CommandPanel settings={settings} match={match} onSend={submit} />
        </Tabs.Content>
      )}
      <Tabs.Content value="timeline">
        {renderSearch()}
        <TimelinePanel
          {...{ settings, match, entries, hits, search, colors, typeColors }}
          onShow={replay && openMove}
        />
      </Tabs.Content>
      <Tabs.Content value="state">
        <StatePanel match={match} />
      </Tabs.Content>
      <Tabs.Content value="view">
        <ViewPanel settings={settings} match={match} />
      </Tabs.Content>
      <Tabs.Content value="saves">{saves}</Tabs.Content>
    </>
  );
  const chooseTab = (name: string) => {
    setTab({ replay: Boolean(replay), name });
  };
  const panel = {
    name: 'tools',
    label: 'the tools',
    foldsForMatch: true,
    startsOpen,
    isInert,
    tongue: { open: 'Open the tools', fold: 'Fold the tools' },
  };
  return (
    <ShownMatchContext value={place}>
      <NamedPlayers settings={settings} match={match} pieces={pieces}>
        {isPhone ? (
          <div className="phone-bar" inert={isInert}>
            <aside aria-label="Tools">
              {match && <MatchStatus settings={settings} match={match} />}
              {replayProps && <ReplaySection {...replayProps} isShort />}
              <Toolbar {...options} isCollapsed hasScreens={false} />
            </aside>
          </div>
        ) : isNarrow ? (
          <SidePanel {...panel} side="bottom" className="dock">
            {(isFolded, toggle) => (
              <aside aria-label="Tools">
                {match && <MatchStatus settings={settings} match={match} />}
                <Tabs.Root
                  // Folded, no tab is open, and a click on one opens it.
                  value={isFolded ? '' : shownTab}
                  onValueChange={(name) => {
                    chooseTab(name);
                    if (isFolded) toggle();
                  }}
                  activationMode="manual"
                  className="tabs"
                >
                  <div className="dock-bar">
                    <Tabs.List aria-label="Tools" className="tab-list">
                      {replay && <Tabs.Trigger value="moves">Moves</Tabs.Trigger>}
                      {triggers}
                      <Tabs.Trigger value="options">Options</Tabs.Trigger>
                    </Tabs.List>
                    <Toolbar {...options} isCollapsed />
                  </div>
                  {replayProps && (
                    <ReplaySection {...replayProps} isShort={isFolded || shownTab !== 'moves'} />
                  )}
                  {!isFolded && (
                    <>
                      {contents}
                      <Tabs.Content value="options" className="match-options">
                        <MatchOptions {...options} />
                      </Tabs.Content>
                    </>
                  )}
                </Tabs.Root>
              </aside>
            )}
          </SidePanel>
        ) : (
          <>
            <SidePanel {...panel} side="right" className="side">
              {(isCollapsed) => (
                <aside aria-label="Tools">
                  <Toolbar {...options} isCollapsed={isCollapsed} />
                  {match && <MatchStatus settings={settings} match={match} />}
                  {!isCollapsed && (
                    <Tabs.Root value={shownTab} onValueChange={chooseTab} className="tabs">
                      <Tabs.List aria-label="Tools" className="tab-list">
                        {triggers}
                      </Tabs.List>
                      {contents}
                    </Tabs.Root>
                  )}
                </aside>
              )}
            </SidePanel>
            {replayProps && <ReplayDrawer {...replayProps} isInert={isInert} />}
          </>
        )}
      </NamedPlayers>
    </ShownMatchContext>
  );
}
