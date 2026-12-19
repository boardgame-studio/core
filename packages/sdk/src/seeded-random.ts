import { invalidArgument } from './errors.js';
import type { Random } from './random.js';

/** The generator's memory: four unsigned 32-bit integers. Keep it secret during a match. */
export type RandomState = readonly [number, number, number, number];

/** A random number generator whose future can be saved and restored. */
export interface SeededRandom extends Random {
  getState(): RandomState;
}

/**
 * Creates a generator from a seed. The same seed gives the same numbers everywhere.
 *
 * The generator is xoshiro128** 1.1 (https://prng.di.unimi.it). FNV-1a hashes the seed to 64 bits,
 * and SplitMix64 expands them into the first state. The numbers are not suitable for cryptography.
 *
 * A change to this algorithm breaks every recorded match.
 */
export function createRandom(seed: string): SeededRandom {
  let hash = hashSeed(seed);
  const next = () => {
    hash = BigInt.asUintN(64, hash + 0x9e3779b97f4a7c15n);
    return mix(hash);
  };
  const [first, second] = [next(), next()];
  return restoreRandom([low(first), high(first), low(second), high(second)]);
}

/** Continues from a state that `getState` returned earlier. */
export function restoreRandom(state: RandomState): SeededRandom {
  const words: readonly number[] = state;
  const valid =
    words.length === 4 &&
    words.every((word) => Number.isInteger(word) && word >= 0 && word < RANGE) &&
    words.some((word) => word !== 0);
  if (!valid) throw invalidArgument('The state of the random number generator is not valid.');

  let [a, b, c, d] = state;

  /** Returns the next integer from 0 up to, but not including, 2^32. */
  function nextWord(): number {
    const result = Math.imul(rotateLeft(Math.imul(b, 5), 7), 9) >>> 0;
    const shifted = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= shifted;
    d = rotateLeft(d, 11);
    return result;
  }

  /** Returns an integer from 0 up to, but not including, the limit. */
  function below(limit: number): number {
    // Values above the last full multiple would make small results more likely, so draw again.
    const end = RANGE - (RANGE % limit);
    let word = nextWord();
    while (word >= end) word = nextWord();
    return word % limit;
  }

  const random: SeededRandom = {
    integer(min, max) {
      if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) || min > max) {
        throw invalidArgument(`Expected two integers in order, but got ${min} and ${max}.`);
      }
      if (max - min >= RANGE) throw invalidArgument('The range is larger than 2^32.');
      return min + below(max - min + 1);
    },

    rollDice(count, sides = 6) {
      if (!Number.isSafeInteger(count) || count < 0) {
        throw invalidArgument(`Expected a number of dice, but got ${count}.`);
      }
      return Array.from({ length: count }, () => random.integer(1, sides));
    },

    shuffle<Item>(items: readonly Item[]) {
      const result = [...items];
      for (let last = result.length - 1; last > 0; last--) {
        const other = below(last + 1);
        [result[last], result[other]] = [result[other] as Item, result[last] as Item];
      }
      return result;
    },

    pick<Item>(items: readonly Item[]) {
      if (items.length === 0) throw invalidArgument('Cannot pick from an empty list.');
      return items[below(items.length)] as Item;
    },

    pickWeighted(choices) {
      const total = choices.reduce((sum, { weight }) => sum + weight, 0);
      const valid = choices.every(({ weight }) => Number.isSafeInteger(weight) && weight >= 0);
      if (!valid || total < 1 || total > RANGE) {
        throw invalidArgument('Weights must be integers from 0, with a total from 1 to 2^32.');
      }
      let position = below(total);
      for (const { item, weight } of choices) {
        if (position < weight) return item;
        position -= weight;
      }
      throw new Error('Unreachable: the position is always inside the total weight.');
    },

    getState: () => [a >>> 0, b >>> 0, c >>> 0, d >>> 0],
  };
  return random;
}

const RANGE = 2 ** 32;

const rotateLeft = (word: number, bits: number) => (word << bits) | (word >>> (32 - bits));
const low = (value: bigint) => Number(BigInt.asUintN(32, value));
const high = (value: bigint) => Number(value >> 32n);

/** FNV-1a over the UTF-16 code units of the seed, low byte first. */
function hashSeed(seed: string): bigint {
  let hash = 0xcbf29ce484222325n;
  for (let index = 0; index < seed.length; index++) {
    const unit = seed.charCodeAt(index);
    for (const byte of [unit & 0xff, unit >>> 8]) {
      hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
    }
  }
  return hash;
}

/** The output function of SplitMix64. */
function mix(value: bigint): bigint {
  let mixed = value;
  mixed = BigInt.asUintN(64, (mixed ^ (mixed >> 30n)) * 0xbf58476d1ce4e5b9n);
  mixed = BigInt.asUintN(64, (mixed ^ (mixed >> 27n)) * 0x94d049bb133111ebn);
  return mixed ^ (mixed >> 31n);
}
