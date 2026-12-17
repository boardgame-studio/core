/** Reports incorrect use of the platform. Illegal moves are not thrown: see `reject`. */
export class PlatformError extends Error {
  override readonly name = 'PlatformError';

  constructor(
    /** A stable code for programs, such as `INVALID_ARGUMENT`. */
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export function invalidArgument(message: string): PlatformError {
  return new PlatformError('INVALID_ARGUMENT', message);
}
