/**
 * Reports a failed check. Test runners such as Vitest show the difference between `expected` and
 * `actual`.
 */
export class MatchAssertionError extends Error {
  override readonly name = 'MatchAssertionError';

  constructor(
    message: string,
    readonly expected?: unknown,
    readonly actual?: unknown,
  ) {
    super(message);
  }
}
