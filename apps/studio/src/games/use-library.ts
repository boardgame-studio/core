import type { LibraryFolder } from '@boardgame-studio/studio-protocol';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

export interface LibraryState {
  /** `null` while the list is loading. */
  readonly folders: readonly LibraryFolder[] | null;
  /** Says that a request is running. */
  readonly isBusy: boolean;
  readonly error: string | null;
  /** Resolves with `false` after a problem. */
  readonly add: (folder: string) => Promise<boolean>;
  readonly remove: (folder: string) => Promise<boolean>;
  /** Leaves this page, and shows the game. */
  readonly open: (folder: string) => Promise<boolean>;
}

/** The list of all games, and everything that changes it. */
export function useLibrary(): LibraryState {
  const [folders, setFolders] = useState<readonly LibraryFolder[] | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async (action: () => Promise<void>): Promise<boolean> => {
    setIsBusy(true);
    try {
      await action();
      setError(null);
      return true;
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
      return false;
    } finally {
      setIsBusy(false);
    }
  }, []);

  useEffect(() => {
    let isActive = true;
    const load = () => {
      api.readLibrary().then(
        (next) => {
          if (isActive) setFolders(next);
        },
        (reason: unknown) => {
          if (isActive) setError(reason instanceof Error ? reason.message : String(reason));
        },
      );
    };
    load();
    // The files can change while the developer is somewhere else.
    window.addEventListener('focus', load);
    return () => {
      isActive = false;
      window.removeEventListener('focus', load);
    };
  }, []);

  const change = (action: () => Promise<void>) =>
    run(async () => {
      await action();
      setFolders(await api.readLibrary());
    });
  return {
    folders,
    isBusy,
    error,
    add: (folder) => change(() => api.addFolder(folder)),
    remove: (folder) => change(() => api.removeFolder(folder)),
    open: (folder) =>
      run(async () => {
        const { url } = await api.openGame(folder);
        location.assign(url);
      }),
  };
}
