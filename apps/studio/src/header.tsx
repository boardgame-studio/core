import type { GameInfo, ProjectInfo } from '@boardgame-studio/studio-protocol';

/** Names the open project and the exact version of its code. */
export function Header({ project, game }: { project: ProjectInfo; game: GameInfo | null }) {
  const { manifest, code, platformVersion, gamesUrl } = project;
  return (
    <header className="header">
      <a href={gamesUrl}>All games</a>
      <h1>{manifest.name}</h1>
      <p className="description">{manifest.description}</p>
      <dl>
        {game && (
          <div>
            <dt>Rules</dt>
            <dd>version {game.version}</dd>
          </div>
        )}
        <div>
          <dt>Code</dt>
          <dd>
            {code === null
              ? 'unknown version, without git'
              : `${code.commit.slice(0, 7)}${code.hasChanges ? ' with changes' : ''}`}
          </dd>
        </div>
        <div>
          <dt>Platform</dt>
          <dd>{platformVersion}</dd>
        </div>
      </dl>
    </header>
  );
}
