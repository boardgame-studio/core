import { Tabs } from 'radix-ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useProject } from './api/use-project.js';
import type { GameConnection } from './game/game-connection.js';
import { GameFrame } from './game/game-frame.js';
import { DEFAULT_SCREEN, SCREENS } from './game/screens.js';
import { Header } from './header.js';
import { Messages } from './messages.js';
import { CommandPanel } from './panels/command-panel.js';
import { MatchPanel } from './panels/match-panel.js';
import { getPlayerName } from './panels/players.js';
import { StatePanel } from './panels/state-panel.js';
import { TimelinePanel } from './panels/timeline-panel.js';
import { ViewPanel } from './panels/view-panel.js';
import { readMatchFile } from './saves/match-file.js';
import { SavePanel } from './saves/save-panel.js';
import { SavesList } from './saves/saves-list.js';
import { MatchSetup } from './setup/match-setup.js';

/** The game is in the middle, and the tools are at the side. */
export function App({ connection }: { connection: GameConnection }) {
  const { project, error } = useProject();
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const { url, game, settings, match, refusal, failure, viewer } = state;
  const [screen, setScreen] = useState(DEFAULT_SCREEN);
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

  const load = (file: unknown) => {
    if (!game) return;
    const { settings: next, saved } = readMatchFile(game, file);
    connection.start(next, saved);
  };

  return (
    <div className="studio">
      <Header project={project} game={game} />
      <Messages state={state} projectProblem={project.problem ?? error} connection={connection} />
      <main className="stage">
        <GameFrame
          url={url}
          name={project.manifest.name}
          screen={SCREENS[screen] ?? null}
          attach={connection.attach}
        />
        {!settings && (
          <div className="cover">
            {game ? (
              <div className="welcome">
                <MatchSetup
                  key={JSON.stringify(game)}
                  game={game}
                  refusal={refusal}
                  onStart={(next) => {
                    connection.start(next);
                  }}
                />
                <section className="card">
                  <h2>Saved matches</h2>
                  <SavesList version={0} onLoad={load} />
                </section>
              </div>
            ) : (
              !failure && <p role="status">Loading the game…</p>
            )}
          </div>
        )}
      </main>
      {settings && (
        <aside className="side" aria-label="Tools">
          <div className="toolbar" role="toolbar" aria-label="Match">
            <button
              type="button"
              onClick={() => {
                connection.start(settings);
              }}
            >
              Restart
            </button>
            <button
              type="button"
              onClick={() => {
                connection.leave();
              }}
            >
              Leave match
            </button>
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
            {match && (
              <label>
                Show as{' '}
                <select
                  value={viewer ?? ''}
                  onChange={({ target }) => {
                    connection.setViewer(target.value === '' ? null : target.value);
                  }}
                >
                  <option value="">Person at turn</option>
                  {match.saved.players.map((id) => (
                    <option key={id} value={id}>
                      {getPlayerName(settings, match, id)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              Screen{' '}
              <select
                value={screen}
                onChange={({ target }) => {
                  setScreen(target.value);
                }}
              >
                {Object.keys(SCREENS).map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            </label>
          </div>
          <Tabs.Root defaultValue="match" className="tabs">
            <Tabs.List aria-label="Tools" className="tab-list">
              <Tabs.Trigger value="match">Match</Tabs.Trigger>
              <Tabs.Trigger value="commands">Commands</Tabs.Trigger>
              <Tabs.Trigger value="timeline">Timeline</Tabs.Trigger>
              <Tabs.Trigger value="state">State</Tabs.Trigger>
              <Tabs.Trigger value="view">Player view</Tabs.Trigger>
              <Tabs.Trigger value="saves">Saves</Tabs.Trigger>
            </Tabs.List>
            <Tabs.Content value="match">
              {match && <MatchPanel settings={settings} match={match} />}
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
              {match && <TimelinePanel settings={settings} match={match} />}
            </Tabs.Content>
            <Tabs.Content value="state">{match && <StatePanel match={match} />}</Tabs.Content>
            <Tabs.Content value="view">
              {match && <ViewPanel settings={settings} match={match} />}
            </Tabs.Content>
            <Tabs.Content value="saves">
              {match && <SavePanel settings={settings} match={match} onLoad={load} />}
            </Tabs.Content>
          </Tabs.Root>
        </aside>
      )}
    </div>
  );
}
