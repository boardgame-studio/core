import { Tabs } from 'radix-ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { SavedMatch } from '@boardgame-studio/core-engine';
import { nameOfTime, NO_VERSION, type MatchSettings } from '@boardgame-studio/studio-protocol';
import type { SaveKey } from './api/client.js';
import { useProject } from './api/use-project.js';
import type { GameConnection } from './game/game-connection.js';
import { GameFrame } from './game/game-frame.js';
import { useRecording } from './game/use-recording.js';
import { DEFAULT_SCREEN, SCREENS } from './game/screens.js';
import { GuideButtons, GuideDrawer } from './guides/guide-drawer.js';
import { BuildSelect, useBuildChoice } from './builds.js';
import { BackLink, Header } from './header.js';
import { GameInfoContext, useHost } from './host.js';
import { Messages } from './messages.js';
import { CommandPanel } from './panels/command-panel.js';
import { EndScreen } from './panels/end-screen.js';
import { LogPanel } from './panels/log-panel.js';
import { MatchPanel } from './panels/match-panel.js';
import { ReplayBar } from './panels/replay-bar.js';
import { Seats } from './panels/seats.js';
import { StatePanel } from './panels/state-panel.js';
import { LessonCard } from './panels/lesson-card.js';
import { TimelinePanel } from './panels/timeline-panel.js';
import { ViewPanel } from './panels/view-panel.js';
import { useKeptPlaytest } from './saves/keep-playtest.js';
import { readMatchFile } from './saves/match-file.js';
import { Replays } from './saves/replays.js';
import { SavePanel } from './saves/save-panel.js';
import { Playtest } from './setup/playtest.js';
import { SidePanel } from './side-panel.js';
import { Toolbar } from './toolbar.js';

/** The game is in the middle, and the tools are at the side. */
export function App({ connection }: { connection: GameConnection }) {
  const { menu, page, gamesLink, section, recording } = useHost();
  const { chosen } = useBuildChoice();
  const { project, error } = useProject();
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const { url, game, settings, match, refusal, failure, viewer, playback, renderer, isReturning } =
    state;
  const { written, problem: keepProblem } = useKeptPlaytest(state);
  const replay = match?.replay ?? null;
  const isCovered = page !== undefined;
  /** A replay from the page Replays is a part of that page, and ends when the designer leaves it. */
  const isFromReplays = useRef(false);
  useEffect(() => {
    if (section !== 'playtest' || isCovered || !isFromReplays.current) return;
    isFromReplays.current = false;
    if (connection.getState().match?.replay) connection.leave();
  }, [section, isCovered, connection]);
  useRecording(connection, recording);
  const [screen, setScreen] = useState(DEFAULT_SCREEN);
  /** The match whose end screen the developer has closed. */
  const [closedEnd, setClosedEnd] = useState<object | null>(null);
  /** The guide of the game that is open, by its place in `game.json`. */
  const [guide, setGuide] = useState<number | null>(null);
  /**
   * The tab that the developer chose, for a running match or for a replay. Without a choice, a
   * replay starts with its timeline.
   */
  const [tab, setTab] = useState<{ readonly replay: boolean; readonly name: string } | null>(null);
  // A new match starts with its first tab again.
  if (!settings && tab) setTab(null);
  const shownTab = tab?.replay === Boolean(replay) ? tab.name : replay ? 'timeline' : 'match';
  const name = project?.manifest.name;
  useEffect(() => {
    if (name !== undefined) document.title = `${name} - Boardgame Studio`;
  }, [name]);

  if (!project) {
    return (
      <div className="studio">
        <header className="header">
          <BackLink>{gamesLink}</BackLink>
        </header>
        {menu}
        {isCovered && <main className="page">{page}</main>}
        <main className="stage" inert={isCovered}>
          <div className="notice">
            <p role={error === null ? 'status' : 'alert'}>{error ?? 'Opening the game…'}</p>
            {error !== null && chosen !== null && <BuildSelect />}
          </div>
        </main>
      </div>
    );
  }

  const gameVersion = project.manifest.version ?? NO_VERSION;
  /** Starts a match that the Studio keeps, in a new file unless it continues one. */
  const play = (
    next: MatchSettings,
    saved: SavedMatch | null = null,
    playtest: SaveKey = { version: gameVersion, name: nameOfTime(new Date()) },
  ) => {
    connection.start(next, saved, playtest);
  };
  const load = (file: unknown, playtest?: SaveKey) => {
    if (!game) return;
    const { settings: next, saved } = readMatchFile(game, file);
    play(next, saved, playtest);
  };
  const watch = (file: unknown) => {
    if (!game) return;
    const { settings: next, saved } = readMatchFile(game, file);
    connection.watch(next, saved);
  };
  const replays = game && (
    <Replays
      bots={game.bots}
      version={written}
      refusal={section === 'replays' ? refusal : null}
      onWatch={(file) => {
        isFromReplays.current = section === 'replays';
        watch(file);
      }}
    />
  );
  // A match that runs goes on behind the replays, until one of them opens.
  const covering = page ?? (section === 'replays' && !replay ? replays : undefined);
  const hasCover = isCovered || (section === 'replays' && !replay);
  const showRevision = (revision: number) => {
    connection.showRevision(revision);
  };
  /** Shows a move in a replay. A running match first becomes a replay. */
  const openMove = (revision: number) => {
    if (replay || !settings || !match) {
      showRevision(revision);
      return;
    }
    setTab({ replay: true, name: 'log' });
    connection.watch(settings, match.saved, revision);
  };

  return (
    <div className="studio">
      <Header
        project={project}
        game={game}
        isReplay={replay !== null}
        seats={
          settings && match && !hasCover ? (
            <Seats game={game} settings={settings} match={match} />
          ) : undefined
        }
      >
        {!hasCover && (
          <GuideButtons guides={project.manifest.guides} open={guide} onOpen={setGuide} />
        )}
      </Header>
      {menu}
      <Messages
        state={state}
        projectProblem={project.problem ?? error ?? keepProblem}
        connection={connection}
      />
      {hasCover && (
        <GameInfoContext value={game}>
          <main className="page">{covering}</main>
        </GameInfoContext>
      )}
      <main className="stage" inert={hasCover}>
        {guide !== null && guide < project.manifest.guides.length && (
          <GuideDrawer
            index={guide}
            onClose={() => {
              setGuide(null);
            }}
          />
        )}
        {settings && match?.lesson && !match.lesson.isShown && <LessonCard lesson={match.lesson} />}
        <GameFrame
          url={url}
          name={project.manifest.name}
          screen={SCREENS[screen] ?? null}
          attach={connection.attach}
        />
        {settings && match?.result && !replay && closedEnd !== settings && (
          <EndScreen
            settings={settings}
            match={match}
            onNewMatch={() => {
              connection.leave();
            }}
            onReplay={() => {
              connection.watch(settings, match.saved);
            }}
            onClose={() => {
              setClosedEnd(settings);
            }}
          />
        )}
        {!settings && (
          <div className="cover">
            {isReturning && (
              <div className="notice">
                <p role="status">Back to the playtest…</p>
              </div>
            )}
            {recording && !refusal && !failure && (
              <div className="notice">
                <p role="status">Opening the match…</p>
              </div>
            )}
            {!isReturning && (!recording || refusal !== null) && (game ?? !failure) && (
              <Playtest
                name={project.manifest.name}
                game={game}
                gameKey={connection.id}
                isBundle={project.bundle !== null && chosen === null}
                refusal={refusal}
                renderer={renderer}
                onRenderer={(next) => {
                  connection.setRenderer(next);
                }}
                onStart={(next) => {
                  play(next);
                }}
                onLearn={(next) => {
                  connection.start(next);
                }}
                onContinue={load}
                written={written}
              />
            )}
            {section === undefined && replays}
            {!game && failure && chosen !== null && <BuildSelect />}
          </div>
        )}
      </main>
      {settings && (
        <SidePanel name="tools" side="right" label="the tools" className="side" isInert={hasCover}>
          {(isCollapsed) => (
            <aside aria-label="Tools">
              <Toolbar
                connection={connection}
                game={game}
                renderer={renderer}
                settings={settings}
                match={match}
                viewer={viewer}
                screen={screen}
                onScreen={setScreen}
                isCollapsed={isCollapsed}
                onRestart={() => {
                  if (settings.tutorial) connection.start(settings);
                  else play(settings);
                }}
              />
              {match && replay && (
                <ReplayBar
                  isCollapsed={isCollapsed}
                  match={match}
                  replay={replay}
                  playback={playback}
                  onShow={showRevision}
                  onPlay={(isPlaying) => {
                    connection.setPlaying(isPlaying);
                  }}
                  onSpeed={(speed) => {
                    connection.setSpeed(speed);
                  }}
                />
              )}
              {!isCollapsed && (
                <>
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
                      {!replay && <Tabs.Trigger value="commands">Commands</Tabs.Trigger>}
                      <Tabs.Trigger value="timeline">Timeline</Tabs.Trigger>
                      <Tabs.Trigger value="state">State</Tabs.Trigger>
                      <Tabs.Trigger value="view">Player view</Tabs.Trigger>
                      <Tabs.Trigger value="saves">Saves</Tabs.Trigger>
                    </Tabs.List>
                    <Tabs.Content value="log">
                      {match && <LogPanel settings={settings} match={match} onOpen={openMove} />}
                    </Tabs.Content>
                    <Tabs.Content value="match">
                      {match && (
                        <MatchPanel bots={game?.bots ?? []} settings={settings} match={match} />
                      )}
                    </Tabs.Content>
                    <Tabs.Content value="commands">
                      {match && (
                        <CommandPanel
                          settings={settings}
                          match={match}
                          onSend={(player, command) => connection.submit(player, command)}
                        />
                      )}
                    </Tabs.Content>
                    <Tabs.Content value="timeline">
                      {match && (
                        <TimelinePanel
                          settings={settings}
                          match={match}
                          onShow={replay && showRevision}
                        />
                      )}
                    </Tabs.Content>
                    <Tabs.Content value="state">
                      {match && <StatePanel match={match} />}
                    </Tabs.Content>
                    <Tabs.Content value="view">
                      {match && <ViewPanel settings={settings} match={match} />}
                    </Tabs.Content>
                    <Tabs.Content value="saves">
                      {match && (
                        <SavePanel
                          gameVersion={gameVersion}
                          settings={settings}
                          match={match}
                          onLoad={load}
                          onWatch={watch}
                        />
                      )}
                    </Tabs.Content>
                  </Tabs.Root>
                </>
              )}
            </aside>
          )}
        </SidePanel>
      )}
    </div>
  );
}
