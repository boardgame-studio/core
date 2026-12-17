/** Data that survives a round trip through JSON without changing. */
export type JsonValue =
  null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

/**
 * Checks that a value survives a round trip through JSON without changing.
 *
 * It rejects values that JSON drops or alters, such as `undefined`, `NaN`, `-0`, dates, maps,
 * class instances, sparse arrays, and circular references.
 */
export function isJsonValue(value: unknown): value is JsonValue {
  return check(value, new Set());
}

function check(value: unknown, ancestors: Set<object>): boolean {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return true;
  if (typeof value === 'number') return Number.isFinite(value) && !Object.is(value, -0);
  if (typeof value !== 'object' || ancestors.has(value)) return false;

  const entries = Array.isArray(value) ? arrayEntries(value) : objectEntries(value);
  if (entries === null) return false;

  ancestors.add(value);
  const valid = entries.every((entry) => check(entry, ancestors));
  ancestors.delete(value);
  return valid;
}

/** Returns the items, or null when the array has holes or extra properties. */
function arrayEntries(value: readonly unknown[]): readonly unknown[] | null {
  const keys = Reflect.ownKeys(value).filter((key) => key !== 'length');
  const dense = keys.length === value.length && keys.every((key, index) => key === String(index));
  return dense ? value : null;
}

/** Returns the property values, or null when the object is not plain data. */
function objectEntries(value: object): readonly unknown[] | null {
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;

  const descriptors = Object.entries(Object.getOwnPropertyDescriptors(value));
  const plain =
    Object.getOwnPropertySymbols(value).length === 0 &&
    descriptors.every(([key, item]) => key !== 'toJSON' && item.enumerable && 'value' in item);
  return plain ? descriptors.map(([, item]) => item.value as unknown) : null;
}
