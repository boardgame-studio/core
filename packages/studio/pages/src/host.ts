import { createContext, use, type ReactNode } from 'react';

/** What the program around the pages does for them. */
export interface StudioHost {
  /** Leads to the list of games. */
  readonly gamesLink: ReactNode;
  /** Leads to the settings, at the right end of the bar. Its content is a `SettingsIcon`. */
  readonly settingsLink?: ReactNode;
  /** The menu with the pages of a game, at its side. */
  readonly menu?: ReactNode;
  /**
   * What the pages show without a running match: the form for a new one, or the replays. Without it,
   * the replays are below the form.
   */
  readonly section?: 'playtest' | 'replays';
  /** Another page of the menu, instead of the game. A match goes on behind it. */
  readonly page?: ReactNode;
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
