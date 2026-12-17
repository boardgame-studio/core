import type { JsonValue } from '@boardgame-studio/game-sdk';

/** The first place where two values differ. A missing value is `undefined`. */
export interface Difference {
  /** For example `state.hands.ana[2]`. */
  readonly path: string;
  readonly expected: JsonValue | undefined;
  readonly actual: JsonValue | undefined;
}

/** Compares plain JSON data. The order of the keys in an object does not matter. */
export function findDifference(
  expected: unknown,
  actual: unknown,
  path: string,
): Difference | null {
  if (expected === actual) return null;
  if (!isContainer(expected) || !isContainer(actual)) return difference(expected, actual, path);
  if (Array.isArray(expected) !== Array.isArray(actual)) {
    return difference(expected, actual, path);
  }
  for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
    const found = findDifference(
      valueOf(expected, key),
      valueOf(actual, key),
      Array.isArray(expected) ? `${path}[${key}]` : `${path}.${key}`,
    );
    if (found) return found;
  }
  return null;
}

function difference(expected: unknown, actual: unknown, path: string): Difference {
  return { path, expected: expected as JsonValue, actual: actual as JsonValue };
}

function isContainer(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null;
}

function valueOf(container: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.hasOwn(container, key) ? container[key] : undefined;
}
