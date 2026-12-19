/**
 * Returns a function that calls `load`. A result is reported only when no newer call has started, so
 * an old answer that arrives late does not replace a newer one.
 */
export function keepNewest<T>(
  load: () => Promise<T>,
  onValue: (value: T) => void,
  onError: (error: unknown) => void,
): () => void {
  let newest = 0;
  return () => {
    newest += 1;
    const call = newest;
    load().then(
      (value) => {
        if (call === newest) onValue(value);
      },
      (error: unknown) => {
        if (call === newest) onError(error);
      },
    );
  };
}
