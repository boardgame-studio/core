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
  return findNonJson(value) === null;
}

/**
 * Finds the first part of a value that is not plain JSON data, and returns the path to it, such as
 * `.hands.ana[2]`. The path is empty when the value itself is the problem. Returns `null` when
 * everything is valid.
 *
 * `isKnown` can name objects that were checked before, so that they are not checked again.
 */
export function findNonJson(
  value: unknown,
  isKnown: (value: object) => boolean = () => false,
): string | null {
  const ancestors = new Set<object>();

  function check(current: unknown): string | null {
    if (current === null || typeof current === 'boolean' || typeof current === 'string') {
      return null;
    }
    if (typeof current === 'number') {
      return Number.isFinite(current) && !Object.is(current, -0) ? null : '';
    }
    if (typeof current !== 'object' || ancestors.has(current)) return '';
    if (isKnown(current)) return null;

    ancestors.add(current);
    const problem = Array.isArray(current) ? checkArray(current) : checkObject(current);
    ancestors.delete(current);
    return problem;
  }

  function checkArray(items: readonly unknown[]): string | null {
    // Holes and extra properties change the list of keys.
    const keys = Reflect.ownKeys(items);
    if (keys.length !== items.length + 1) return '';
    for (let index = 0; index < items.length; index++) {
      if (!Object.hasOwn(items, index)) return '';
      const problem = check(items[index]);
      if (problem !== null) return `[${index}]${problem}`;
    }
    return null;
  }

  function checkObject(object: object): string | null {
    const prototype: unknown = Object.getPrototypeOf(object);
    if (prototype !== Object.prototype && prototype !== null) return '';
    if (Object.getOwnPropertySymbols(object).length > 0) return '';
    for (const [key, property] of Object.entries(Object.getOwnPropertyDescriptors(object))) {
      const valid = key !== 'toJSON' && property.enumerable === true && 'value' in property;
      const problem = valid ? check(property.value) : '';
      if (problem !== null) return `.${key}${problem}`;
    }
    return null;
  }

  return check(value);
}
