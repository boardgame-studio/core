import type { BuildInfo } from '@boardgame-studio/studio-protocol';
import { createContext, use, useCallback, useEffect, useId, useState } from 'react';
import { listBuilds } from './api/client.js';
import { Select } from './select.js';

/** What the Studio plays: the files of the game folder as they are now, or one of its builds. */
export interface BuildChoice {
  /** The newest first. */
  readonly builds: readonly BuildInfo[];
  /** The version of the chosen build, or `null` for the files as they are now. */
  readonly chosen: string | null;
  /** What plays now: the chosen one, unless a replay needs the build of its own version. */
  readonly played: string | null;
  readonly choose: (build: string | null) => void;
  /** Reads the list again, such as after a build. */
  readonly refresh: () => Promise<void>;
}

export const BuildChoiceContext = createContext<BuildChoice | null>(null);

export function useBuildChoice(): BuildChoice {
  const choice = use(BuildChoiceContext);
  if (!choice) throw new Error('There is no choice of builds.');
  return choice;
}

/** Lists the builds of a game, and again when the developer returns from a terminal. */
export function useBuilds(game: string): Pick<BuildChoice, 'builds' | 'refresh'> {
  const [builds, setBuilds] = useState<readonly BuildInfo[]>([]);
  const refresh = useCallback(
    // The page of the game shows every problem with the server.
    () => listBuilds(game).then(setBuilds, () => undefined),
    [game],
  );
  useEffect(() => {
    const load = () => void refresh();
    load();
    window.addEventListener('focus', load);
    return () => {
      window.removeEventListener('focus', load);
    };
  }, [refresh]);
  return { builds, refresh };
}

const LATEST = '';

/** Chooses what the next match plays. */
export function BuildSelect() {
  const { builds, chosen, choose } = useBuildChoice();
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>Build</label>
      <Select
        id={id}
        value={chosen ?? LATEST}
        options={[
          { value: LATEST, label: 'Latest (your files as they are now)' },
          ...builds.map((build) => ({ value: build.version, label: describeBuild(build) })),
        ]}
        onChange={(next) => {
          choose(next === LATEST ? null : next);
        }}
      />
      {builds.length === 0 && (
        <span className="hint">
          Each version that you build with <code>bgs build</code> joins this list.
        </span>
      )}
    </div>
  );
}

function describeBuild({ version, builtAt }: BuildInfo): string {
  const time = new Date(builtAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return `${version}, built ${time}`;
}
