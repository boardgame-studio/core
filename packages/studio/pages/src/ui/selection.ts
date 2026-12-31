'use client';

import { useRef, useState } from 'react';

/** What somebody has selected in a list. */
export interface Selection {
  /** In the order of the list. What the list does not show now is not in it. */
  readonly ids: readonly string[];
  readonly has: (id: string) => boolean;
  /** Selects an item or not. With `toHere`, also all between the last one and this. */
  readonly toggle: (id: string, toHere?: boolean) => void;
  readonly areAll: boolean;
  readonly selectAll: () => void;
  readonly clear: () => void;
}

/**
 * Selects several items of a list. `listed` has the IDs of what the list shows now: an item that a
 * filter hides, or that is gone, is not selected, so nobody deletes what they do not see.
 */
export function useSelection(listed: readonly string[]): Selection {
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const last = useRef<string | null>(null);
  const ids = listed.filter((id) => chosen.has(id));
  return {
    ids,
    has: (id) => chosen.has(id) && listed.includes(id),
    toggle: (id, toHere = false) => {
      const next = new Set(ids);
      const isAdded = !next.has(id);
      const from = toHere && last.current !== null ? listed.indexOf(last.current) : -1;
      const to = listed.indexOf(id);
      const touched = from < 0 ? [id] : listed.slice(Math.min(from, to), Math.max(from, to) + 1);
      for (const one of touched) {
        if (isAdded) next.add(one);
        else next.delete(one);
      }
      last.current = id;
      setChosen(next);
    },
    areAll: listed.length > 0 && ids.length === listed.length,
    selectAll: () => {
      setChosen(new Set(listed));
    },
    clear: () => {
      last.current = null;
      setChosen(new Set());
    },
  };
}
