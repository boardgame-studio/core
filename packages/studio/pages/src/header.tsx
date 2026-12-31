import { NO_VERSION, type GameInfo, type ProjectInfo } from '@boardgame-studio/studio-protocol';
import { ChevronLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { useHost } from './host.js';

/** The way to the list of games. */
export function BackLink({ children }: { children: ReactNode }) {
  return (
    <div className="back">
      <ChevronLeft aria-hidden size={20} />
      {children}
    </div>
  );
}

/** Names the open project and the exact version of its code. */
export function Header({
  project,
  game,
  seats,
  isReplay = false,
  children,
}: {
  project: ProjectInfo;
  game: GameInfo | null;
  /** Who plays the running match, instead of what the game is about. */
  seats?: ReactNode;
  isReplay?: boolean;
  /** Buttons for the open game, such as its guides. */
  children?: ReactNode;
}) {
  const { gamesLink } = useHost();
  const { manifest, code, bundle, platformVersion } = project;
  return (
    <header className="header match-bar">
      <BackLink>{gamesLink}</BackLink>
      <h1>{manifest.name}</h1>
      {seats === undefined ? (
        <p className="description">{manifest.description}</p>
      ) : (
        <>
          <span className="badge">
            {isReplay ? 'Replay with' : 'Playtest of'}{' '}
            {bundle === null ? 'your files' : (manifest.version ?? NO_VERSION)}
          </span>
          {seats}
        </>
      )}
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
            <dt>Build</dt>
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
