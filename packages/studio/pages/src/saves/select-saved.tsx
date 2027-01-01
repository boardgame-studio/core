import { ConfirmButton } from '../confirm-button.js';
import type { Selection } from '@boardgame-studio/design-system/selection';

/** Selects a match of a list. With the Shift key, also all between the last one and this. */
export function SelectSaved({
  id,
  name,
  selection,
}: {
  id: string;
  name: string;
  selection: Selection;
}) {
  return (
    <label className="select-box">
      <input
        type="checkbox"
        aria-label={`Select ${name}`}
        checked={selection.has(id)}
        onChange={({ nativeEvent }) => {
          selection.toggle(id, (nativeEvent as MouseEvent).shiftKey);
        }}
      />
    </label>
  );
}

/** Above a list of matches: selects all, and deletes the selected ones after a question. */
export function SavedBar({
  count,
  selection,
  onDelete,
}: {
  /** How many the list has. */
  count: number;
  selection: Selection;
  onDelete: (ids: readonly string[]) => void;
}) {
  const { ids, areAll } = selection;
  if (count < 2 && ids.length === 0) return null;
  const what = ids.length === 1 ? '1 match' : `${ids.length} matches`;
  return (
    <div className="select-bar">
      <label>
        <input
          type="checkbox"
          checked={areAll}
          ref={(box) => {
            if (box) box.indeterminate = ids.length > 0 && !areAll;
          }}
          onChange={areAll ? selection.clear : selection.selectAll}
        />
        <span aria-live="polite">{ids.length === 0 ? 'Select all' : `${ids.length} selected`}</span>
      </label>
      {ids.length > 0 && (
        <ConfirmButton
          title={`Delete ${what}?`}
          text={`${ids.length === 1 ? 'It is' : 'They are'} deleted from this computer. This cannot be undone.`}
          action={`Delete ${ids.length === 1 ? 'it' : 'them'}`}
          cancel={`Keep ${ids.length === 1 ? 'it' : 'them'}`}
          onConfirm={() => {
            onDelete(ids);
          }}
        >
          Delete {what}
        </ConfirmButton>
      )}
    </div>
  );
}
