import { readFileSync } from 'node:fs';
import type {
  PresentationFixture,
  ScreenPanel,
  WorldNode,
} from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { compareScenes, EMPTY_SCENE, SCREEN, toScene, WORLD } from '../src/scene/compare.js';

const dot = (id: string, change: Partial<WorldNode> = {}): WorldNode =>
  ({ kind: 'shape', id, form: { type: 'circle', radius: 5 }, ...change }) as WorldNode;
const group = (id: string, children: readonly WorldNode[]): WorldNode => ({
  kind: 'group',
  id,
  children,
});
const scene = (children: readonly WorldNode[], panels: readonly ScreenPanel[] = []) =>
  toScene({ version: 1, revision: 0, world: { children }, screen: { panels } });

/** Compares two worlds, and names the nodes instead of listing them completely. */
function compare(before: readonly WorldNode[], after: readonly WorldNode[]) {
  const { created, updated, ...rest } = compareScenes(scene(before), scene(after));
  return {
    ...rest,
    created: created.map(({ node }) => node.id),
    updated: updated.map(({ node }) => node.id),
  };
}
const nothing = { removed: [], created: [], updated: [], arranged: [] };

describe('compareScenes', () => {
  it('finds nothing in an equal model', () => {
    const build = () => [group('a', [dot('b', { x: 1 })]), dot('c')];
    expect(compare(build(), build())).toEqual(nothing);
    expect(compare([dot('a')], [dot('a', { x: undefined } as object)])).toEqual(nothing);
  });

  it('creates everything at the start, parents first', () => {
    const { created, arranged } = compareScenes(
      EMPTY_SCENE,
      scene(
        [group('a', [group('b', [dot('c')])])],
        [{ kind: 'container', id: 'panel', layout: 'row', children: [] }],
      ),
    );
    expect(created.map(({ node, parent }) => [node.id, parent])).toEqual([
      ['a', WORLD],
      ['b', 'a'],
      ['c', 'b'],
      ['panel', SCREEN],
    ]);
    expect(arranged).toContainEqual({ parent: 'b', children: ['c'] });
    expect(arranged).toContainEqual({ parent: SCREEN, children: ['panel'] });
  });

  it('updates only the node that changed', () => {
    const before = [group('a', [dot('b'), dot('c')])];
    const after = [group('a', [dot('b'), dot('c', { x: 4 })])];
    expect(compare(before, after)).toEqual({ ...nothing, updated: ['c'] });
    expect(compare([dot('a', { fill: '#000000' })], [dot('a')]).updated).toEqual(['a']);
  });

  it('adds and removes nodes', () => {
    expect(compare([dot('a'), dot('b')], [dot('b'), dot('c')])).toEqual({
      removed: ['a'],
      created: ['c'],
      updated: [],
      arranged: [{ parent: WORLD, children: ['b', 'c'] }],
    });
  });

  it('moves a node to another parent', () => {
    const before = [group('a', [dot('piece')]), group('b', [])];
    const after = [group('a', []), group('b', [dot('piece')])];
    expect(compare(before, after)).toEqual({
      ...nothing,
      arranged: [
        { parent: 'a', children: [] },
        { parent: 'b', children: ['piece'] },
      ],
    });
  });

  it('moves a card from the screen to the world', () => {
    const card = { kind: 'card', id: 'card', width: 1, height: 1, face: null } as const;
    const hand = (children: readonly (typeof card)[]): ScreenPanel[] => [
      { kind: 'container', id: 'hand', layout: 'row', children },
    ];
    expect(compareScenes(scene([], hand([card])), scene([card], hand([])))).toEqual({
      ...nothing,
      arranged: [
        { parent: WORLD, children: ['card'] },
        { parent: 'hand', children: [] },
      ],
    });
  });

  it('orders nodes by layer, and then by their place in the list', () => {
    const nodes = [
      dot('a', { layer: 1 }),
      dot('b'),
      dot('c', { layer: 1 }),
      dot('d', { layer: -1 }),
    ];
    expect(compare([], nodes).arranged).toEqual([
      { parent: WORLD, children: ['d', 'b', 'a', 'c'] },
    ]);
    expect(compare([dot('a'), dot('b')], [dot('b'), dot('a')]).arranged).toEqual([
      { parent: WORLD, children: ['b', 'a'] },
    ]);
  });

  it('replaces a node that changed its kind, and keeps its children', () => {
    const container = (children: ScreenPanel['children']): ScreenPanel[] => [
      { kind: 'container', id: 'x', layout: 'row', children },
    ];
    const child = dot('child') as ScreenPanel['children'][number];
    const changes = compareScenes(
      scene([], container([child])),
      scene([group('x', [dot('child')])]),
    );
    expect(changes.removed).toEqual(['x']);
    expect(changes.created.map(({ node }) => node.id)).toEqual(['x']);
    expect(changes.arranged).toContainEqual({ parent: 'x', children: ['child'] });
  });

  it('arranges a parent again when a child is replaced', () => {
    const text: WorldNode = { kind: 'text', id: 'a', text: '', size: 1, color: '#000000' };
    expect(compare([dot('a')], [text]).arranged).toEqual([{ parent: WORLD, children: ['a'] }]);
  });

  it('finds few changes in a move of a real game', () => {
    const file = new URL(
      '../../presentation-contract/fixtures/tic-tac-toe-win.json',
      import.meta.url,
    );
    const { previous, model } = JSON.parse(readFileSync(file, 'utf8')) as PresentationFixture;
    if (!previous) throw new Error('The fixture has no previous model.');
    const changes = compareScenes(toScene(previous), toScene(model));
    expect(changes.created.map(({ node }) => node.id)).toContain('mark-2');
    expect(changes.updated.map(({ node }) => node.id)).not.toContain('mark-0');
    expect(changes.removed).toEqual([]);
  });
});
