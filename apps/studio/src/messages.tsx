import type { GameConnection, GameState } from './game/game-connection.js';

/** Everything that went wrong, from the most to the least important. */
export function Messages({
  state: { failure, notices, isStuck },
  projectProblem,
  connection,
}: {
  state: GameState;
  /** A problem with the files of the project or with the server. */
  projectProblem: string | null;
  connection: GameConnection;
}) {
  if (!isStuck && !failure && projectProblem === null && notices.length === 0) return null;
  return (
    <div className="messages">
      {isStuck && (
        <div role="alert" className="problem">
          The game does not answer. It can be an endless loop, or a debugger that has stopped it.{' '}
          <button
            type="button"
            onClick={() => {
              connection.replacePage();
            }}
          >
            Load the game again
          </button>
        </div>
      )}
      {failure && (
        <div role="alert" className="problem">
          <pre>{failure.message}</pre>
          {failure.stack !== null && (
            <details>
              <summary>Where it happened</summary>
              <pre>{failure.stack}</pre>
            </details>
          )}
        </div>
      )}
      {projectProblem !== null && (
        <pre role="alert" className="problem">
          {projectProblem}
        </pre>
      )}
      {notices.length > 0 && (
        <ul role="status">
          {notices.map((notice, index) => (
            <li key={index}>{notice}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
