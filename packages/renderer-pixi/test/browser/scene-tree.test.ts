import type { GamePresentationModel, WorldNode } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import { SceneTree } from '../../src/scene/scene-tree.js';

const dot = (id: string, x = 0): WorldNode => ({
  kind: 'shape',
  id,
  x,
  form: { type: 'circle', radius: 5 },
});
const show = (children: readonly WorldNode[]): GamePresentationModel => ({
  version: 1,
  revision: 0,
  world: { children },
  screen: { panels: [{ kind: 'container', id: 'panel', layout: 'row', children: [] }] },
});

const createTree = () => new SceneTree({ getTexture: () => null, getFontFamily: () => 'serif' });
const update = (tree: SceneTree, model: GamePresentationModel) => {
  tree.update(model, new Map([['panel', { x: 0, y: 0, width: 0, height: 0 }]]));
};

describe('SceneTree', () => {
  it('keeps the display objects of nodes that stay', () => {
    const tree = createTree();
    update(tree, show([dot('a'), dot('b')]));
    const [a, b] = [tree.getView('a'), tree.getView('b')];
    update(tree, show([dot('b', 7), dot('a')]));
    expect(tree.getView('a')).toBe(a);
    expect(tree.getView('b')).toBe(b);
    expect(b?.root.x).toBe(7);
    expect(tree.world.children).toEqual([b?.root, a?.root]);
  });

  it('keeps a child whose parent is removed', () => {
    const tree = createTree();
    update(tree, show([{ kind: 'group', id: 'box', children: [dot('a')] }]));
    const [box, a] = [tree.getView('box'), tree.getView('a')];
    update(tree, show([dot('a')]));
    expect(box?.root.destroyed).toBe(true);
    expect(a?.root.destroyed).toBe(false);
    expect(tree.world.children).toEqual([a?.root]);
  });

  it('separates the board from the screen', () => {
    const tree = createTree();
    update(tree, show([dot('a')]));
    expect(tree.world.children).toEqual([tree.getView('a')?.root]);
    expect(tree.screen.children).toEqual([tree.getView('panel')?.root]);
  });
});
