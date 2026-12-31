import type { MatchInfo } from '@boardgame-studio/studio-protocol';
import { useMemo } from 'react';
import { useGameApi, type SaveKey } from '../api/client.js';
import { deleteAll, useKept } from './use-kept.js';

/** A match in a file: one that the designer saved under a name, or a playtest that was kept. */
export interface KeptMatch extends MatchInfo {
  readonly kind: 'save' | 'playtest';
}

/** Tells the matches of a list apart. */
export const idOf = ({ kind, version, name }: KeptMatch): string => `${kind}/${version}/${name}`;

/** All matches of a game in files, the newest first. */
export function useMatches(version: number) {
  const { saves, playtests } = useGameApi();
  const both = useMemo(
    () => ({
      list: async (): Promise<KeptMatch[]> => {
        const [saved, played] = await Promise.all([saves.list(), playtests.list()]);
        return [
          ...saved.map((match) => ({ ...match, kind: 'save' as const })),
          ...played.map((match) => ({ ...match, kind: 'playtest' as const })),
        ].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
      },
    }),
    [saves, playtests],
  );
  const { items, error, run, reload } = useKept(both, version);
  const storeOf = ({ kind }: KeptMatch) => (kind === 'save' ? saves : playtests);
  return {
    matches: items,
    error,
    /** Reads a match, and gives it to `use`, with the file that the match can go on in. */
    open: (match: KeptMatch, use: (file: unknown, playtest?: SaveKey) => void) => {
      run(
        storeOf(match)
          .read(match)
          .then((file) => {
            // A saved position stays as it is, so what follows it is a new playtest.
            if (match.kind === 'save') use(file);
            else use(file, { version: match.version, name: match.name });
          }),
      );
    },
    measure: (match: KeptMatch) => storeOf(match).measure(match),
    remove: (gone: readonly KeptMatch[]) => {
      run(deleteAll(gone, (match) => storeOf(match).delete(match)).finally(reload));
    },
  };
}
