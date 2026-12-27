import type { SoundHost } from './sound.js';

/** What the host of a match in a browser gives to a renderer. */
export interface BrowserHost {
  /** Where the renderer draws. It fills this element, and follows its size. */
  readonly element: HTMLElement;
  /** The name of the game, for screen readers. */
  readonly label: string;
  /** The address of each asset of the game, by its ID. */
  readonly assets: Readonly<Record<string, string>>;
  /**
   * How fast animations run now. It is 1 normally, more in a fast replay, and the renderer reads it
   * before each animation.
   */
  readonly getAnimationSpeed: () => number;
  /** What the player wants to hear. `plugin-sound` plays with it. */
  readonly sound: SoundHost;
  /** Tells the developer something, such as an image that could not load. The match continues. */
  readonly reportNotice: (message: string) => void;
  /** Reports a bug in the renderer. The host stops the match then. */
  readonly reportError: (error: unknown) => void;
}
