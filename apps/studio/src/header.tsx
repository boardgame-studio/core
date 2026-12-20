import { GAMES_PAGE, type GameInfo, type ProjectInfo } from '@boardgame-studio/studio-protocol';
import type { ReactNode } from 'react';
import { Link } from './navigation.js';

/** Names the open project and the exact version of its code. */
export function Header({
  project,
  game,
  children,
}: {
  project: ProjectInfo;
  game: GameInfo | null;
  /** Buttons for the open game, such as its guides. */
  children?: ReactNode;
}) {
  const { manifest, code, bundle, platformVersion } = project;
  return (
    <header className="header">
      <Link to={GAMES_PAGE}>All games</Link>
      <h1>{manifest.name}</h1>
      <p className="description">{manifest.description}</p>
      {children}
      <dl>
        {game && (
          <div>
            <dt>Rules</dt>
            <dd>version {game.version}</dd>
          </div>
        )}
        {bundle === null ? (
          <div>
            <dt>Code</dt>
            <dd>
              {code === null
                ? 'unknown version, without git'
                : `${code.commit.slice(0, 7)}${code.hasChanges ? ' with changes' : ''}`}
            </dd>
          </div>
        ) : (
          <div>
            <dt>Bundle</dt>
            <dd>{bundle}</dd>
          </div>
        )}
        <div>
          <dt>Platform</dt>
          <dd>{platformVersion}</dd>
        </div>
      </dl>
    </header>
  );
}
