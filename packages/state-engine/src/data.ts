import { findNonJson, PlatformError } from '@boardgame-studio/game-sdk';

/** Objects that are checked and frozen, together with everything inside them. */
const sealed = new WeakSet();

/**
 * Checks that data from a game is plain JSON data, and makes it unchangeable.
 *
 * A new state usually shares most of its parts with the previous one. Those parts are skipped.
 */
export function seal<Value>(value: Value, name: string): Value {
  const problem = findNonJson(value, (object) => sealed.has(object));
  if (problem !== null) {
    throw new PlatformError(
      'INVALID_GAME_DATA',
      `The value at "${name}${problem}" is not plain JSON data, so it cannot be saved.`,
    );
  }
  freeze(value);
  return value;
}

function freeze(value: unknown): void {
  if (typeof value !== 'object' || value === null || sealed.has(value)) return;
  Object.values(value).forEach(freeze);
  sealed.add(Object.freeze(value));
}

/** Copies plain JSON data, so that its owner can still change the original. */
export function copy<Value>(value: Value): Value {
  return JSON.parse(JSON.stringify(value)) as Value;
}
