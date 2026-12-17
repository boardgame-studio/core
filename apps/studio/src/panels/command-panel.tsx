import type { CommandProblem, MatchReport, MatchSettings } from '@boardgame-studio/studio-protocol';
import { useId, useState } from 'react';
import { PlayerSelect } from './player-select.js';
import { getPlayerName } from './players.js';

/** So many actions fit on the screen. The filter finds the others. */
const SHOWN_ACTIONS = 60;

interface Outcome {
  readonly command: string;
  readonly player: string;
  /** `null` when the rules accepted the command. */
  readonly problem: CommandProblem | null;
}

/** Sends any command as any player, also commands that the rules must refuse. */
export function CommandPanel({
  settings,
  match,
  onSend,
}: {
  settings: MatchSettings;
  match: MatchReport;
  onSend: (player: string, command: unknown) => Promise<CommandProblem | null>;
}) {
  const { activePlayers, actions } = match;
  const id = useId();
  /** Until somebody chooses, it is the player at turn. */
  const [choice, setChoice] = useState<string | null>(null);
  const [filter, setFilter] = useState('');
  const [text, setText] = useState('');
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const player = choice ?? activePlayers[0] ?? match.viewer;
  const available = actions[player] ?? [];
  const found = available
    .map((action) => JSON.stringify(action))
    .filter((action) => action.toLowerCase().includes(filter.trim().toLowerCase()));
  const command = parse(text);

  const send = (json: string) => {
    void onSend(player, JSON.parse(json)).then((problem) => {
      setOutcome({ command: json, player, problem });
    });
  };

  return (
    <div className="command-panel">
      <PlayerSelect
        label="Send as"
        settings={settings}
        match={match}
        value={player}
        onChange={setChoice}
      />
      <section aria-label="Available actions">
        <h2>Available actions</h2>
        {available.length === 0 && (
          <p className="hint">
            {activePlayers.includes(player)
              ? 'The game lists no actions for this player.'
              : 'It is not the turn of this player.'}
          </p>
        )}
        {available.length > SHOWN_ACTIONS / 4 && (
          <input
            type="search"
            aria-label="Search actions"
            placeholder="Search"
            value={filter}
            onChange={({ target }) => {
              setFilter(target.value);
            }}
          />
        )}
        <ul>
          {found.slice(0, SHOWN_ACTIONS).map((action) => (
            <li key={action}>
              <button
                type="button"
                aria-label={`Send ${action}`}
                onClick={() => {
                  send(action);
                }}
              >
                <code>{action}</code>
              </button>
              <button
                type="button"
                aria-label={`Edit ${action}`}
                onClick={() => {
                  setText(JSON.stringify(JSON.parse(action), null, 2));
                }}
              >
                Edit
              </button>
            </li>
          ))}
        </ul>
        {found.length > SHOWN_ACTIONS && (
          <p className="hint">{found.length - SHOWN_ACTIONS} more. Search to find them.</p>
        )}
      </section>
      <form
        aria-label="Own command"
        onSubmit={(event) => {
          event.preventDefault();
          send(text);
        }}
      >
        <label htmlFor={id}>Own command as JSON</label>
        <textarea
          id={id}
          rows={5}
          spellCheck={false}
          placeholder='{ "type": "…" }'
          value={text}
          onChange={({ target }) => {
            setText(target.value);
          }}
        />
        <button type="submit" disabled={command === undefined}>
          Send
        </button>{' '}
        {text !== '' && command === undefined && (
          <span className="problem">This is not valid JSON.</span>
        )}
      </form>
      <div role="status" aria-label="Answer of the rules">
        {outcome && (
          <Answer outcome={outcome} name={getPlayerName(settings, match, outcome.player)} />
        )}
      </div>
    </div>
  );
}

function Answer({ outcome: { command, problem }, name }: { outcome: Outcome; name: string }) {
  return (
    <>
      <p>
        {name} sent <code>{command}</code>
      </p>
      {problem === null ? (
        <p>The rules accepted it.</p>
      ) : (
        <div className="problem">
          <p>
            <code>{problem.code}</code> {problem.message}
          </p>
          {problem.details !== undefined && <pre>{JSON.stringify(problem.details, null, 2)}</pre>}
        </div>
      )}
    </>
  );
}

/** Returns `undefined` when the text is not JSON, because `null` is. */
function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
