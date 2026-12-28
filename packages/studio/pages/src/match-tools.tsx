import type {
  CommandProblem,
  GameInfo,
  MatchReport,
  MatchSettings,
} from '@boardgame-studio/studio-protocol';
import { Tabs } from 'radix-ui';
import { useMemo, useState, type ReactNode } from 'react';
import type { Playback } from './game/playback.js';
import { MatchStatus } from './panels/about-match.js';
import type { AnalysisState } from './panels/analysis.js';
import { ColorChoice } from './panels/color-choice.js';
import { CommandPanel } from './panels/command-panel.js';
import { useEventColors, useSelection } from './panels/event-colors.js';
import { LogPanel } from './panels/log-panel.js';
import { NamedPlayers, type PieceColors } from './panels/player-name.js';
import { ReplayDrawer } from './panels/replay-drawer.js';
import { SearchBar } from './panels/search-bar.js';
import { findRevisions, fitSearch, isSearching, useSearch } from './panels/search.js';
import { StatePanel } from './panels/state-panel.js';
import { TimelinePanel } from './panels/timeline-panel.js';
import { createTimeline } from './panels/timeline.js';
import { ViewPanel } from './panels/view-panel.js';
import { ShownMatchContext, SidePanel } from './side-panel.js';
import { Toolbar, type MatchControls } from './toolbar.js';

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
 * opened them. The page gives them their places: `side` and `drawer` in a grid (see `layout.css`).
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
  /** One of `SCREENS`. */
  screen: string;
  onScreen: (screen: string) => void;
  playback: Playback;
  controls: ToolControls;
  /** What `analyze` found until now. */
  analysis?: AnalysisState | null;
  /** The JSON of `analytics.json` of the game, for the order of its numbers. */
  analytics?: unknown;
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
   * starts with its timeline.
   */
  const [tab, setTab] = useState<{ readonly replay: boolean; readonly name: string } | null>(null);
  const shownTab = tab?.replay === Boolean(replay) ? tab.name : replay ? 'timeline' : 'log';
  const { submit, openMove } = controls;
  const [only] = useState({});
  const place = shown ?? only;
  const [asked, setSearch] = useSearch(place, shown === undefined);
  const entries = useMemo(() => (match ? createTimeline(match) : []), [match]);
  const players = match?.saved.players;
  const search = useMemo(() => fitSearch(asked, players ?? [], entries), [asked, players, entries]);
  const log = match?.log;
  const hits = useMemo(() => findRevisions(entries, log ?? [], search), [entries, log, search]);
  const [colors, setColor] = useEventColors(match);
  const [selected, setSelected] = useSelection(place);
  const renderSearch = (more?: ReactNode) =>
    match &&
    entries.length > 0 && (
      <SearchBar
        {...{ settings, match, entries, hits, search }}
        onSearch={setSearch}
        onShow={replay && openMove}
      >
        {more}
      </SearchBar>
    );
  return (
    <ShownMatchContext value={place}>
      <NamedPlayers settings={settings} match={match} pieces={pieces}>
        <SidePanel
          name="tools"
          side="right"
          label="the tools"
          className="side"
          foldsForMatch
          startsOpen={startsOpen}
          tongue={{ open: 'Open the tools', fold: 'Fold the tools' }}
          isInert={isInert}
        >
          {(isCollapsed) => (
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
              />
              {match && <MatchStatus settings={settings} match={match} />}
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
                    {!replay && submit && <Tabs.Trigger value="commands">Commands</Tabs.Trigger>}
                    <Tabs.Trigger value="timeline">Timeline</Tabs.Trigger>
                    <Tabs.Trigger value="state">State</Tabs.Trigger>
                    <Tabs.Trigger value="view">Player view</Tabs.Trigger>
                    {saves !== undefined && <Tabs.Trigger value="saves">Saves</Tabs.Trigger>}
                  </Tabs.List>
                  {match && (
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
                        {renderSearch(
                          replay && (
                            <ColorChoice
                              {...{ selected, colors }}
                              shown={entries.flatMap(({ revision }) =>
                                !isSearching(search) || hits.has(revision) ? [revision] : [],
                              )}
                              onSelect={setSelected}
                              onColor={(color) => {
                                setColor(selected, color);
                              }}
                            />
                          ),
                        )}
                        <TimelinePanel
                          {...{ settings, match, entries, hits, search, colors, selected }}
                          onSelect={setSelected}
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
                  )}
                </Tabs.Root>
              )}
            </aside>
          )}
        </SidePanel>
        {match && replay && (
          <ReplayDrawer
            {...{ settings, match, replay, entries, hits, search, playback, analysis, analytics }}
            {...{ isInert, controls, colors }}
          />
        )}
      </NamedPlayers>
    </ShownMatchContext>
  );
}
