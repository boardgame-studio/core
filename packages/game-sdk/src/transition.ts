import type { JsonValue } from './json.js';

/** The outcome of one command: a new state with events, or the reason for the refusal. */
export type TransitionResult<State, Event> =
  | { readonly ok: true; readonly state: State; readonly events: readonly Event[] }
  | { readonly ok: false; readonly error: RuleError };

/** Explains why the rules refuse a command. It must not reveal hidden information. */
export interface RuleError {
  /** A stable code for programs, such as `CELL_OCCUPIED`. */
  readonly code: string;
  /** An explanation for people. */
  readonly message: string;
  readonly details?: JsonValue;
}
