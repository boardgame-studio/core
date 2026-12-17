import { describe, expect, it } from 'vitest';
import { createTree, getChildren, isSame, matches, summarize } from '../src/inspect/tree.js';

const changesOf = (value: unknown, before: unknown) =>
  Object.fromEntries(
    getChildren(createTree(value, { value: before })).map(({ key, change }) => [key, change]),
  );

describe('the tree of a state', () => {
  it('marks what has changed', () => {
    expect(changesOf({ a: 1, b: [1, 2], c: null }, { a: 2, b: [1, 2], d: 0 })).toEqual({
      a: 'changed',
      b: 'none',
      c: 'added',
      d: 'removed',
    });
    expect(changesOf([1, 2, 3], [1])).toEqual({ 0: 'none', 1: 'added', 2: 'added' });
  });

  it('marks nothing without an earlier state', () => {
    const tree = createTree({ a: 1 }, null);
    expect(tree.change).toBe('none');
    expect(getChildren(tree)).toMatchObject([{ key: 'a', change: 'none' }]);
  });

  it('finds keys and values', () => {
    const tree = createTree({ players: [{ name: 'Ana', score: 12 }] }, null);
    const find = (text: string) => matches(tree, { text, onlyChanges: false });
    expect(['ana', 'SCORE', '12', 'players', ''].map(find)).toEqual([true, true, true, true, true]);
    expect(find('boris')).toBe(false);
  });

  it('can show only changes', () => {
    const tree = createTree({ a: { b: 1 }, c: 2 }, { value: { a: { b: 0 }, c: 2 } });
    const shown = getChildren(tree).filter((node) =>
      matches(node, { text: '', onlyChanges: true }),
    );
    expect(shown.map(({ key }) => key)).toEqual(['a']);
  });
});

describe('isSame', () => {
  it('compares JSON data', () => {
    expect(isSame({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(isSame([], {})).toBe(false);
    expect(isSame({ a: 1 }, { b: 1 })).toBe(false);
    expect(isSame(null, {})).toBe(false);
  });
});

describe('summarize', () => {
  it('is short', () => {
    expect([[1, 2], { a: 1 }, 'x', null].map(summarize)).toEqual(['[2]', '{1}', '"x"', 'null']);
  });
});
