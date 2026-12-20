/**
 * What the host of a match in a terminal gives to a renderer. The renderer writes plain text, and
 * reads what the player types, one line at a time.
 */
export interface TerminalHost {
  /** Writes text to the terminal. A line ends with `\n`. */
  readonly write: (text: string) => void;
  /**
   * Waits for the next line that the player types, without its end. Resolves with `null` when the
   * input ends, or when the match stops.
   */
  readonly readLine: () => Promise<string | null>;
  /** How many characters fit on a line. */
  readonly columns: number;
  /** Tells the player something that is not part of the game. The match continues. */
  readonly reportNotice: (message: string) => void;
  /** Reports a bug in the renderer. The host stops the match then. */
  readonly reportError: (error: unknown) => void;
}
