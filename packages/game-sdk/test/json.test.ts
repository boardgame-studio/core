import { describe, expect, it } from 'vitest';
import { findNonJson, isJsonValue } from '../src/index.js';

const shared = { suit: 'hearts' };
const circular: Record<string, unknown> = {};
circular.self = circular;

class Card {
  suit = 'hearts';
}

describe('isJsonValue', () => {
  it.each([
    ['null', null],
    ['a string', 'x'],
    ['a number', 1.5],
    ['nested data', { board: [[null, 'x'], []], turn: 0, done: false }],
    ['the same object used twice', [shared, shared]],
    ['an object without a prototype', Object.assign(Object.create(null) as object, { a: 1 })],
  ])('accepts %s', (_name, value) => {
    expect(isJsonValue(value)).toBe(true);
    expect(JSON.parse(JSON.stringify(value))).toEqual(value);
  });

  it.each<[string, unknown]>([
    ['undefined', undefined],
    ['an undefined property', { a: undefined }],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['negative zero', -0],
    ['a bigint', 1n],
    ['a function', () => 1],
    ['a date', new Date(0)],
    ['a map', new Map()],
    ['a class instance', new Card()],
    ['a sparse array', new Array(2)],
    ['an array with extra properties', Object.assign([1], { extra: 1 })],
    ['a symbol key', { [Symbol('a')]: 1 }],
    [
      'a getter',
      {
        get a() {
          return 1;
        },
      },
    ],
    ['a circular reference', circular],
  ])('rejects %s', (_name, value) => {
    expect(isJsonValue(value)).toBe(false);
  });
});

describe('findNonJson', () => {
  it('returns the path to the first problem', () => {
    expect(findNonJson({ hands: { ana: ['QS', undefined] } })).toBe('.hands.ana[1]');
    expect(findNonJson([1, { when: new Date(0) }])).toBe('[1].when');
    expect(findNonJson(undefined)).toBe('');
    expect(findNonJson({ a: [1, 2] })).toBeNull();
  });

  it('does not check known objects again', () => {
    const known = { broken: undefined };
    expect(findNonJson({ known })).toBe('.known.broken');
    expect(findNonJson({ known }, (value) => value === known)).toBeNull();
  });
});
