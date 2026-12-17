/** A part of a value. Objects can leave out properties, and lists must be complete. */
export type Expected<Value> = Value extends readonly (infer Item)[]
  ? readonly Expected<Item>[]
  : Value extends object
    ? { readonly [Key in keyof Value]?: Expected<Value[Key]> }
    : Value;

export interface Mismatch {
  /** For example `.hands.ana[2]`. It is empty when the values themselves are different. */
  readonly path: string;
  readonly expected: unknown;
  readonly actual: unknown;
}

/**
 * Finds the first place where plain JSON data does not match the expectation.
 *
 * Properties that the expectation does not mention are ignored. A property that it sets to
 * `undefined` must be missing.
 */
export function findMismatch(expected: unknown, actual: unknown, path = ''): Mismatch | null {
  if (Object.is(expected, actual)) return null;
  if (Array.isArray(expected) && Array.isArray(actual) && expected.length === actual.length) {
    return firstMismatch(expected.keys(), (index) =>
      findMismatch(expected[index], actual[index], `${path}[${index}]`),
    );
  }
  if (isObject(expected) && isObject(actual)) {
    return firstMismatch(Object.keys(expected), (key) =>
      findMismatch(
        expected[key],
        Object.hasOwn(actual, key) ? actual[key] : undefined,
        `${path}.${key}`,
      ),
    );
  }
  return { path, expected, actual };
}

function firstMismatch<Key>(
  keys: Iterable<Key>,
  compare: (key: Key) => Mismatch | null,
): Mismatch | null {
  for (const key of keys) {
    const mismatch = compare(key);
    if (mismatch) return mismatch;
  }
  return null;
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
