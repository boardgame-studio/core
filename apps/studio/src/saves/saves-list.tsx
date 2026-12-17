import type { SaveInfo } from '@boardgame-studio/studio-protocol';
import { useEffect, useState } from 'react';
import { useGameApi } from '../api/client.js';
import { OpenFile } from './open-file.js';

/** Lists the saved matches of the project. */
export function SavesList({
  version,
  onLoad,
  onWatch,
}: {
  /** Another number loads the list again. */
  version: number;
  onLoad: (file: unknown) => void;
  /** Opens the match as a replay. */
  onWatch: (file: unknown) => void;
}) {
  const api = useGameApi();
  const [saves, setSaves] = useState<readonly SaveInfo[]>([]);
  const [error, setError] = useState<string | null>(null);
  /** The save that a second click deletes. */
  const [doomed, setDoomed] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(0);

  useEffect(() => {
    let isActive = true;
    api.listSaves().then(
      (list) => {
        if (isActive) setSaves(list);
      },
      (reason: unknown) => {
        if (isActive) setError(String(reason));
      },
    );
    return () => {
      isActive = false;
    };
  }, [api, version, deleted]);

  const run = (work: Promise<void>) => {
    setError(null);
    work.catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : String(reason));
    });
  };

  return (
    <section className="saves" aria-label="Saved matches">
      {error !== null && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      {saves.length === 0 && <p className="hint">There are no saved matches.</p>}
      <ul>
        {saves.map(({ name, savedAt }) => (
          <li key={name}>
            <span className="name">
              {name} <time dateTime={savedAt}>{new Date(savedAt).toLocaleString()}</time>
            </span>
            <button
              type="button"
              aria-label={`Load ${name}`}
              onClick={() => {
                run(api.readSave(name).then(onLoad));
              }}
            >
              Load
            </button>
            <button
              type="button"
              aria-label={`Replay ${name}`}
              onClick={() => {
                run(api.readSave(name).then(onWatch));
              }}
            >
              Replay
            </button>
            <button
              type="button"
              aria-label={doomed === name ? `Really delete ${name}` : `Delete ${name}`}
              onBlur={() => {
                setDoomed(null);
              }}
              onClick={() => {
                if (doomed !== name) {
                  setDoomed(name);
                  return;
                }
                setDoomed(null);
                run(
                  api.deleteSave(name).then(() => {
                    setDeleted((count) => count + 1);
                  }),
                );
              }}
            >
              {doomed === name ? 'Really delete?' : 'Delete'}
            </button>
          </li>
        ))}
      </ul>
      <OpenFile onOpen={onWatch} />
    </section>
  );
}
