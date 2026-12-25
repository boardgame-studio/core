import type { BuildInfo } from '@boardgame-studio/studio-protocol';
import { createContext, use, useEffect, useId, useState } from 'react';
import { listBuilds } from './api/client.js';

/** What the Studio plays: the files of the game folder as they are now, or one of its builds. */
export interface BuildChoice {
  /** The newest first. */
  readonly builds: readonly BuildInfo[];
  /** The version of the chosen build, or `null` for the files as they are now. */
  readonly chosen: string | null;
  readonly choose: (build: string | null) => void;
}

export const BuildChoiceContext = createContext<BuildChoice | null>(null);

export function useBuildChoice(): BuildChoice {
  const choice = use(BuildChoiceContext);
  if (!choice) throw new Error('There is no choice of builds.');
  return choice;
}

/** Lists the builds of a game, and again when the developer returns from a terminal. */
export function useBuilds(game: string): readonly BuildInfo[] {
  const [builds, setBuilds] = useState<readonly BuildInfo[]>([]);
  useEffect(() => {
    let isActive = true;
    const load = () => {
      listBuilds(game).then(
        (list) => {
          if (isActive) setBuilds(list);
        },
        // A game with an older core does not know its builds. The page of the game shows every other
        // problem with the server.
        () => undefined,
      );
    };
    load();
    window.addEventListener('focus', load);
    return () => {
      isActive = false;
      window.removeEventListener('focus', load);
    };
  }, [game]);
  return builds;
}

const LATEST = '';

/** Chooses what the next match plays. */
export function BuildSelect() {
  const { builds, chosen, choose } = useBuildChoice();
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>Build</label>
      <select
        id={id}
        value={chosen ?? LATEST}
        onChange={({ target }) => {
          choose(target.value === LATEST ? null : target.value);
        }}
      >
        <option value={LATEST}>Latest (your files as they are now)</option>
        {builds.map((build) => (
          <option key={build.version} value={build.version}>
            {describeBuild(build)}
          </option>
        ))}
      </select>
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
