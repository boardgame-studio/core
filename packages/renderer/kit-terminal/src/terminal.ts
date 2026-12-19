/** What the kit needs of a terminal: the `TerminalHost` of the renderer protocol has it. */
export interface Terminal {
  readonly write: (text: string) => void;
  readonly readLine: () => Promise<string | null>;
  readonly columns: number;
}
