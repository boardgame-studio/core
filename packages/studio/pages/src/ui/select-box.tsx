'use client';

import { Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from './button.js';
import { cn } from './cn.js';
import { Confirm } from './dialog.js';
import type { Selection } from './selection.js';
import { plural } from './words.js';

const BOX = 'size-4.5 shrink-0 cursor-pointer accent-make disabled:cursor-default';

/** Selects an item of a list. With the Shift key, also all between the last one and this. */
export function SelectBox({
  id,
  name,
  selection,
  blocked = null,
}: {
  id: string;
  /** What a screen reader calls the item. */
  name: string;
  selection: Selection;
  /** Why it cannot be selected, or `null`. */
  blocked?: string | null;
}) {
  return (
    // A finger needs more room than the box.
    <label
      className={cn(
        '-m-1.5 grid size-9 shrink-0 place-items-center',
        blocked !== null && 'opacity-50',
      )}
      title={blocked ?? undefined}
    >
      <input
        type="checkbox"
        className={BOX}
        aria-label={`Select ${name}`}
        checked={selection.has(id)}
        disabled={blocked !== null}
        onChange={({ nativeEvent }) => {
          selection.toggle(id, (nativeEvent as MouseEvent).shiftKey);
        }}
      />
    </label>
  );
}

/** Above a list with a `SelectBox` for each item: selects all, and has what is done with them. */
export function SelectBar({
  selection,
  count,
  children,
}: {
  selection: Selection;
  /** How many items can be selected. */
  count: number;
  /** The buttons for the selected items. */
  children: ReactNode;
}) {
  const { ids, areAll } = selection;
  if (count < 2 && ids.length === 0) return null;
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
      <label className="flex min-h-9 cursor-pointer items-center gap-2.5 text-[15px] text-quiet">
        <input
          type="checkbox"
          className={BOX}
          checked={areAll}
          ref={(box) => {
            if (box) box.indeterminate = ids.length > 0 && !areAll;
          }}
          onChange={areAll ? selection.clear : selection.selectAll}
        />
        <span aria-live="polite">{ids.length === 0 ? 'Select all' : `${ids.length} selected`}</span>
      </label>
      {ids.length > 0 && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

/** In a `SelectBar`: deletes the selected items after a question. */
export function DeleteSelected({
  selection,
  one,
  many,
  text,
  blocked = null,
  onDelete,
}: {
  selection: Selection;
  /** What the items are, such as `result`. */
  one: string;
  /** Without it, an `s` is added. */
  many?: string;
  /** What will happen, and whether it can be undone. */
  text: ReactNode;
  /** Why nothing can be deleted now, or `null`. */
  blocked?: string | null;
  onDelete: (ids: readonly string[]) => void;
}) {
  const { ids } = selection;
  const what = plural(ids.length, one, many);
  const it = ids.length === 1 ? 'it' : 'them';
  return (
    <Confirm
      trigger={
        <Button size="small" look="danger" blocked={blocked}>
          <Trash2 aria-hidden />
          Delete {what}
        </Button>
      }
      title={`Delete ${what}?`}
      text={text}
      action={`Delete ${it}`}
      cancel={`Keep ${it}`}
      onConfirm={() => {
        onDelete(ids);
      }}
    />
  );
}
