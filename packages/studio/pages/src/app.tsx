import { Tabs } from 'radix-ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useProject } from './api/use-project.js';
import type { GameConnection } from './game/game-connection.js';
import { GameFrame } from './game/game-frame.js';
import { DEFAULT_SCREEN, SCREENS } from './game/screens.js';
import { GuideButtons, GuideDrawer } from './guides/guide-drawer.js';
import { Header } from './header.js';
import { useHost } from './host.js';
import { Messages } from './messages.js';
import { CommandPanel } from './panels/command-panel.js';
import { EndScreen } from './panels/end-screen.js';
import { LogPanel } from './panels/log-panel.js';
import { MatchPanel } from './panels/match-panel.js';
import { ReplayBar } from './panels/replay-bar.js';
import { StatePanel } from './panels/state-panel.js';
import { LessonCard } from './panels/lesson-card.js';
import { TimelinePanel } from './panels/timeline-panel.js';
import { ViewPanel } from './panels/view-panel.js';
import { readMatchFile } from './saves/match-file.js';
import { SavePanel } from './saves/save-panel.js';
import { SavesList } from './saves/saves-list.js';
import { MatchSetup } from './setup/match-setup.js';
import { createTutorialSettings } from './setup/settings.js';
import { Toolbar } from './toolbar.js';

/** The game is in the middle, and the tools are at the side. */
export function App({ connection }: { connection: GameConnection }) {
  const { menu, page } = useHost();
  const { project, error } = useProject();
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const { url, game, settings, match, refusal, failure, viewer, playback, renderer } = state;
  const replay = match?.replay ?? null;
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
      <p className="notice" role={error === null ? 'status' : 'alert'}>
        {error ?? 'Opening the project…'}
      </p>
    );
  }

  const isCovered = page !== undefined;
  const lessons = game && createTutorialSettings(game);
  const load = (file: unknown) => {
    if (!game) return;
    const { settings: next, saved } = readMatchFile(game, file);
    connection.start(next, saved);
  };
  const watch = (file: unknown) => {
    if (!game) return;
    const { settings: next, saved } = readMatchFile(game, file);
    connection.watch(next, saved);
  };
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
      <Header project={project} game={game}>
        {!isCovered && (
          <GuideButtons guides={project.manifest.guides} open={guide} onOpen={setGuide} />
        )}
      </Header>
      {menu}
      <Messages state={state} projectProblem={project.problem ?? error} connection={connection} />
      {isCovered && <main className="page">{page}</main>}
      <main className="stage" inert={isCovered}>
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
            {game ? (
              <div className="welcome">
                {lessons && (
                  <section className="card learn">
                    <h2>New to {name}?</h2>
                    <p>Learn the rules one by one, while you play.</p>
                    <button
                      type="button"
                      className="primary"
                      onClick={() => {
                        connection.start(lessons);
                      }}
                    >
                      Learn to play
                    </button>
                  </section>
                )}
                <MatchSetup
                  key={JSON.stringify(game)}
                  game={game}
                  gameKey={connection.id}
                  refusal={refusal}
                  renderer={renderer}
                  onRenderer={(next) => {
                    connection.setRenderer(next);
                  }}
                  onStart={(next) => {
                    connection.start(next);
                  }}
                />
                <section className="card">
                  <h2>Saved matches</h2>
                  <SavesList version={0} onLoad={load} onWatch={watch} />
                </section>
              </div>
            ) : (
              !failure && <p role="status">Loading the game…</p>
            )}
          </div>
        )}
      </main>
      {settings && (
        <aside className="side" aria-label="Tools" inert={isCovered}>
          <Toolbar
            connection={connection}
            game={game}
            renderer={renderer}
            settings={settings}
            match={match}
            viewer={viewer}
            screen={screen}
            onScreen={setScreen}
          />
          {match && replay && (
            <ReplayBar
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
              {match && <MatchPanel bots={game?.bots ?? []} settings={settings} match={match} />}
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
                <TimelinePanel settings={settings} match={match} onShow={replay && showRevision} />
              )}
            </Tabs.Content>
            <Tabs.Content value="state">{match && <StatePanel match={match} />}</Tabs.Content>
            <Tabs.Content value="view">
              {match && <ViewPanel settings={settings} match={match} />}
            </Tabs.Content>
            <Tabs.Content value="saves">
              {match && (
                <SavePanel settings={settings} match={match} onLoad={load} onWatch={watch} />
              )}
            </Tabs.Content>
          </Tabs.Root>
        </aside>
      )}
    </div>
  );
}
