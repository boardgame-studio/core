import type { GameInfo } from '@boardgame-studio/studio-protocol';
import { createContext, use, type ReactNode } from 'react';
import type { SoundStore } from './sound/volumes.js';

/** A match that the program around the pages opens as a replay. Another object opens it again. */
export interface HostRecording {
  /** The build that played it. */
  readonly version: string;
  /** The file of the match. */
  readonly file: unknown;
  /** Asks the agent of the program about it, at the move on the screen. */
  readonly onAsk?: (move: number) => void;
  /** The designer has left the replay, or plays on from one of its moves. */
  readonly onEnd: (isPlaying: boolean) => void;
}

/** A match in a file that the designer wants to talk about with an agent. */
export interface AskedMatch {
  readonly kind: 'save' | 'playtest';
  readonly version: string;
  readonly name: string;
  /** The move on the screen, when the match is open. */
  readonly move?: number;
}

/** The matches of simulations, as a second view of the page Replays. */
export interface HostSimulations {
  readonly isShown: boolean;
  readonly onShow: (isShown: boolean) => void;
  readonly content: ReactNode;
}

/** What the program around the pages does for them. */
export interface StudioHost {
  /** Where the volumes are, when the storage of the page is not the same for all games. */
  readonly sound?: SoundStore;
  /** Leads to the list of games. */
  readonly gamesLink: ReactNode;
  /** The bar above the pages of a game. A match on the screen has a bar of its own instead. */
  readonly bar?: ReactNode;
  /** The menu with the pages of a game, at its side. */
  readonly menu?: ReactNode;
  /**
   * What the pages show without a running match: the form for a new one, or the replays. Without it,
   * the replays are below the form.
   */
  readonly section?: 'playtest' | 'replays';
  /** Another page of the menu, instead of the game. A match goes on behind it. */
  readonly page?: ReactNode;
  /** A match to watch now, such as one of a simulation. Without it, the replay ends. */
  readonly recording?: HostRecording | undefined;
  /** Without it, the page Replays has only the matches that people played. */
  readonly simulations?: HostSimulations;
  /** Opens an agent that helps with the game. Without it, no match has a button for that. */
  readonly askAgent?: (match: AskedMatch) => void;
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

export const GameInfoContext = createContext<GameInfo | null>(null);

/** For a `page`: what the loaded game says about itself, such as its bots. `null` until it has loaded. */
export const useGameInfo = (): GameInfo | null => use(GameInfoContext);
