import {
  saveNameSchema,
  type MatchReport,
  type MatchSettings,
} from '@boardgame-studio/studio-protocol';
import { useId, useState } from 'react';
import type { AskedMatch } from '../host.js';
import { useGameApi } from '../api/client.js';
import { createMatchFile } from './match-file.js';
import { download } from './open-file.js';
import { SavesList } from './saves-list.js';

/** Saves the match under a name, and loads earlier ones. */
export function SavePanel({
  gameVersion,
  settings,
  match,
  onLoad,
  onWatch,
}: {
  /** The version of the game that is played. */
  gameVersion: string;
  settings: MatchSettings;
  match: MatchReport;
  onLoad: (file: unknown) => void;
  onWatch: (file: unknown, from?: AskedMatch) => void;
}) {
  const { saves } = useGameApi();
  const id = useId();
  const [name, setName] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const parsed = saveNameSchema.safeParse(name.trim());

  return (
    <div className="save-panel">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!parsed.success) return;
          const key = { version: gameVersion, name: parsed.data };
          saves.write(key, createMatchFile(settings, match)).then(
            () => {
              setMessage(`Saved "${parsed.data}" at revision ${match.revision}.`);
              setVersion((count) => count + 1);
            },
            (error: unknown) => {
              setMessage(String(error));
            },
          );
        }}
      >
        <label htmlFor={id}>Name</label>{' '}
        <input
          id={id}
          value={name}
          onChange={({ target }) => {
            setName(target.value);
          }}
        />{' '}
        <button type="submit" disabled={!parsed.success}>
          Save
        </button>
        {name.trim() !== '' && !parsed.success && (
          <p className="problem">{parsed.error.issues[0]?.message}</p>
        )}
      </form>
      <p role="status">{message}</p>
      <p className="hint">A save of version {gameVersion} with the same name is replaced.</p>
      <p>
        <button
          type="button"
          onClick={() => {
            const { game, revision } = match.saved;
            download(`${game.id}-${revision}.json`, createMatchFile(settings, match));
          }}
        >
          Download this match
        </button>
      </p>
      <SavesList version={version} onLoad={onLoad} onWatch={onWatch} />
    </div>
  );
}
