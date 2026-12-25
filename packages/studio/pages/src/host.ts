import { createContext, use, type ReactNode } from 'react';

/** What the program around the pages does for them. */
export interface StudioHost {
  /** Leads to the list of games. */
  readonly gamesLink: ReactNode;
  /** Opens a website from a guide of the game. Without it, a link opens another tab. */
  readonly openWebsite?: (url: string) => void;
  /**
   * Ends the page of a game that does not answer, before it is replaced. A browser cannot do this,
   * and gives the new page a process of its own instead.
   */
  readonly endGamePage?: () => Promise<void>;
}

export const StudioHostContext = createContext<StudioHost | null>(null);

export function useHost(): StudioHost {
  const host = use(StudioHostContext);
  if (!host) throw new Error('There is no host.');
  return host;
}
