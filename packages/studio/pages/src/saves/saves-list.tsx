import type { AskedMatch } from '../host.js';
import { useGameApi, type SaveKey } from '../api/client.js';
import { useSelection } from '@boardgame-studio/design-system/selection';
import { DeleteButton } from './delete-button.js';
import { OpenFile } from './open-file.js';
import { SavedBar, SelectSaved } from './select-saved.js';
import { deleteAll, useKept } from './use-kept.js';

const idOf = ({ version, name }: SaveKey) => `${version}/${name}`;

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
  /** `from` is not there for a file from another place. */
  onWatch: (file: unknown, from?: AskedMatch) => void;
}) {
  const { saves } = useGameApi();
  const { items, error, run, reload } = useKept(saves, version);
  const selection = useSelection(items?.map(idOf) ?? []);
  return (
    <section className="saves" aria-label="Saved matches">
      {error !== null && (
        <p role="alert" className="problem">
          {error}
        </p>
      )}
      {items?.length === 0 && <p className="hint">There are no saved matches.</p>}
      <SavedBar
        count={items?.length ?? 0}
        selection={selection}
        onDelete={(ids) => {
          const gone = items?.filter((save) => ids.includes(idOf(save))) ?? [];
          run(deleteAll(gone, saves.delete).finally(reload));
        }}
      />
      <ul>
        {items?.map((save) => (
          <li key={idOf(save)}>
            <SelectSaved id={idOf(save)} name={save.name} selection={selection} />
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
                const { version, name } = save;
                run(
                  saves.read(save).then((file) => {
                    onWatch(file, { kind: 'save', version, name });
                  }),
                );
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
      <OpenFile
        onOpen={(file) => {
          onWatch(file);
        }}
      />
    </section>
  );
}
