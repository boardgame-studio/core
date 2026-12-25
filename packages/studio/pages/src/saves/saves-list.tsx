import { useGameApi } from '../api/client.js';
import { DeleteButton } from './delete-button.js';
import { OpenFile } from './open-file.js';
import { useKept } from './use-kept.js';

/** Lists the matches that the designer has saved, of all versions of the game. */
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
  const { saves } = useGameApi();
  const { items, error, run, reload } = useKept(saves, version);
  return (
    <section className="saves" aria-label="Saved matches">
      {error !== null && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      {items?.length === 0 && <p className="hint">There are no saved matches.</p>}
      <ul>
        {items?.map((save) => (
          <li key={`${save.version}/${save.name}`}>
            <span className="name">
              {save.name}{' '}
              <span className="when">
                Version {save.version},{' '}
                <time dateTime={save.savedAt}>{new Date(save.savedAt).toLocaleString()}</time>
              </span>
            </span>
            <button
              type="button"
              aria-label={`Load ${save.name}`}
              onClick={() => {
                run(saves.read(save).then(onLoad));
              }}
            >
              Load
            </button>
            <button
              type="button"
              aria-label={`Replay ${save.name}`}
              onClick={() => {
                run(saves.read(save).then(onWatch));
              }}
            >
              Replay
            </button>
            <DeleteButton
              name={save.name}
              onDelete={() => {
                run(saves.delete(save).then(reload));
              }}
            />
          </li>
        ))}
      </ul>
      <OpenFile onOpen={onWatch} />
    </section>
  );
}
