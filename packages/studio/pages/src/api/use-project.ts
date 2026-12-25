import type { ProjectInfo } from '@boardgame-studio/studio-protocol';
import { useEffect, useState } from 'react';
import { useGameApi } from './client.js';
import { keepNewest } from './keep-newest.js';

export interface ProjectState {
  readonly project: ProjectInfo | null;
  readonly error: string | null;
}

/** Loads the project, and again after each change of its files. */
export function useProject(): ProjectState {
  const api = useGameApi();
  const [state, setState] = useState<ProjectState>({ project: null, error: null });
  useEffect(() => {
    let isActive = true;
    // Two changes close together ask twice. The answer to the first can arrive last.
    const load = keepNewest(
      () => api.getProject(),
      (project) => {
        if (isActive) setState({ project, error: null });
      },
      (error) => {
        if (isActive) setState(({ project }) => ({ project, error: String(error) }));
      },
    );
    load();
    // The server does not see a new commit.
    window.addEventListener('focus', load);
    const stop = api.watch(({ type }) => {
      if (type === 'project-changed') load();
    });
    return () => {
      isActive = false;
      window.removeEventListener('focus', load);
      stop();
    };
  }, [api]);
  return state;
}
