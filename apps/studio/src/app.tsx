import { Tabs } from 'radix-ui';
import { useEffect, useSyncExternalStore } from 'react';
import { useProject } from './api/use-project.js';
import type { GameConnection } from './game/game-connection.js';
import { GameFrame } from './game/game-frame.js';
import { Header } from './header.js';
import { MatchPanel } from './panels/match-panel.js';
import { MatchSetup } from './setup/match-setup.js';

/** The game is in the middle, and the tools are at the side. */
export function App({ connection }: { connection: GameConnection }) {
  const { project, error } = useProject();
  const { game, settings, match, refusal, failure } = useSyncExternalStore(
    connection.subscribe,
    connection.getState,
  );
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
  // The commit describes the code only when nothing has changed since.
  const commit = project.code && !project.code.hasChanges ? project.code.commit : null;
  const problem = failure?.message ?? project.problem ?? error;

  return (
    <div className="studio">
      <Header project={project} game={game} />
      {problem !== null && (
        <pre role="alert" className="problem banner">
          {problem}
        </pre>
      )}
      <main className="stage">
        <GameFrame url={connection.url} name={project.manifest.name} attach={connection.attach} />
        {!settings && (
          <div className="cover">
            {game ? (
              <MatchSetup
                key={JSON.stringify(game)}
                game={game}
                refusal={refusal}
                onStart={(next) => {
                  connection.start(next, commit);
                }}
              />
            ) : (
              <p role="status">Loading the game…</p>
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
                connection.start(settings, commit);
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
