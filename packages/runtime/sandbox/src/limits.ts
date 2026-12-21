/**
 * What one step may use. A provider enforces CPU time; `checkStepResult` enforces the rest on the
 * trusted side, so a provider that forgets a limit still cannot get a result committed.
 */
export interface ExecutionLimits {
  /** CPU time for the whole step, the rules and the server agents together, in milliseconds. */
  readonly cpuMs: number;
  /** The size of the request as UTF-8 JSON: mostly the saved match. */
  readonly inputBytes: number;
  /** The size of the result as UTF-8 JSON: the new saved match and every update. */
  readonly outputBytes: number;
  /** How deeply any value of the result may nest. */
  readonly maxDepth: number;
  /** Events of all revisions that the step makes, with all secrets. */
  readonly maxEvents: number;
  /**
   * Moves that server agents may make in one step. After that the step ends, and the trusted side
   * sends a `continue` step when an agent still has to move.
   */
  readonly maxAgentMoves: number;
}

/** Defaults that suit the reference games. The platform may set lower ceilings. */
export const DEFAULT_LIMITS: ExecutionLimits = Object.freeze({
  cpuMs: 2_000,
  inputBytes: 4 * 1024 * 1024,
  outputBytes: 4 * 1024 * 1024,
  maxDepth: 64,
  maxEvents: 1_000,
  maxAgentMoves: 50,
});
