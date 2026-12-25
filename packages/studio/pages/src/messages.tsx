import { useHost } from './host.js';
import type { GameConnection, GameState } from './game/game-connection.js';

/** Everything that went wrong, from the most to the least important. */
export function Messages({
  state: { failure, notices, isStuck, refusal, settings, match },
  projectProblem,
  connection,
}: {
  state: GameState;
  /** A problem with the files of the project or with the server. */
  projectProblem: string | null;
  connection: GameConnection;
}) {
  const { endGamePage } = useHost();
  const replacePage = async () => {
    await endGamePage?.();
    connection.replacePage();
  };
  // Without a match, the form shows it.
  const shownRefusal = settings ? refusal : null;
  const problem = [shownRefusal, projectProblem].filter((text) => text !== null).join('\n\n');
  if (!isStuck && !failure && problem === '' && notices.length === 0) return null;
  return (
    <div className="messages">
      {isStuck && (
        <div role="alert" className="problem">
          The game does not answer. It can be an endless loop, or a debugger that has stopped it.{' '}
          <button
            type="button"
            onClick={() => {
              void replacePage();
            }}
          >
            Load the game again
          </button>
        </div>
      )}
      {failure && (
        <div role="alert" className="problem">
          <pre>{failure.message}</pre>
          {match && (
            <button
              type="button"
              onClick={() => {
                connection.resume();
              }}
            >
              Continue from the last position
            </button>
          )}
          {failure.stack !== null && (
            <details>
              <summary>Where it happened</summary>
              <pre>{failure.stack}</pre>
            </details>
          )}
        </div>
      )}
      {problem !== '' && (
        <pre role="alert" className="problem">
          {problem}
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
