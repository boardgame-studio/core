import { useCallback, useEffect, useState } from 'react';

/** Loads a list of kept matches, and runs what the designer does with them. */
export function useKept<Item>(
  store: { readonly list: () => Promise<Item[]> },
  /** Another number loads the list again. */
  version: number,
) {
  const [items, setItems] = useState<readonly Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [changes, setChanges] = useState(0);
  const fail = useCallback((reason: unknown) => {
    setError(reason instanceof Error ? reason.message : String(reason));
  }, []);

  useEffect(() => {
    let isActive = true;
    store.list().then(
      (list) => {
        if (isActive) setItems(list);
      },
      (reason: unknown) => {
        if (isActive) fail(reason);
      },
    );
    return () => {
      isActive = false;
    };
  }, [store, version, changes, fail]);

  return {
    /** `null` until the list has loaded. */
    items,
    error,
    /** Shows why something did not work. */
    run: (work: Promise<void>) => {
      setError(null);
      work.catch(fail);
    },
    reload: () => {
      setChanges((count) => count + 1);
    },
  };
}

/** Deletes one after the other. The first problem ends it, so that nobody misses it. */
export async function deleteAll<Item>(
  items: readonly Item[],
  remove: (item: Item) => Promise<void>,
): Promise<void> {
  for (const item of items) await remove(item);
}
