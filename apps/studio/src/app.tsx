import { Tabs } from 'radix-ui';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useProject } from './api/use-project.js';
import type { GameConnection } from './game/game-connection.js';
import { GameFrame } from './game/game-frame.js';
import { DEFAULT_SCREEN, SCREENS } from './game/screens.js';
import { Header } from './header.js';
import { Messages } from './messages.js';
import { MatchPanel } from './panels/match-panel.js';
import { MatchSetup } from './setup/match-setup.js';

/** The game is in the middle, and the tools are at the side. */
export function App({ connection }: { connection: GameConnection }) {
  const { project, error } = useProject();
  const state = useSyncExternalStore(connection.subscribe, connection.getState);
  const { url, game, settings, match, refusal, failure } = state;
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
              <MatchSetup
                key={JSON.stringify(game)}
                game={game}
                refusal={refusal}
                onStart={(next) => {
                  connection.start(next);
                }}
              />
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
            </Tabs.List>
            <Tabs.Content value="match">
              {match && <MatchPanel settings={settings} match={match} />}
            </Tabs.Content>
          </Tabs.Root>
        </aside>
      )}
    </div>
  );
}
