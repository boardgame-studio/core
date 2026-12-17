import { describe, expect, it } from 'vitest';
import {
  findModelProblems,
  isIntentOffered,
  listOfferedIntents,
  type GamePresentationModel,
  type InteractionBinding,
  type WorldNode,
} from '../src/index.js';

const circle = (id: string, extra: Partial<WorldNode> = {}) =>
  ({ kind: 'shape', id, form: { type: 'circle', radius: 1 }, label: id, ...extra }) as WorldNode;

const model = (...children: WorldNode[]): GamePresentationModel => ({
  version: 1,
  revision: 0,
  world: { children },
  screen: {
    panels: [
      {
        kind: 'container',
        id: 'controls',
        layout: 'row',
        children: [
          { kind: 'button', id: 'pass', text: 'Pass', interaction: { activate: true } },
          {
            kind: 'button',
            id: 'undo',
            text: 'Undo',
            interaction: { activate: true, disabled: true },
          },
        ],
      },
    ],
  },
});
const withBinding = (interaction: InteractionBinding) =>
  model(circle('piece', { interaction }), circle('cell'), circle('other'));

describe('isIntentOffered', () => {
  it('accepts the actions that a node offers', () => {
    const activate = withBinding({ activate: true });
    expect(isIntentOffered(activate, { type: 'activate', nodeId: 'piece' })).toBe(true);
    expect(isIntentOffered(activate, { type: 'activate', nodeId: 'pass' })).toBe(true);
    expect(isIntentOffered(activate, { type: 'select', nodeId: 'piece' })).toBe(false);
    expect(isIntentOffered(activate, { type: 'activate', nodeId: 'cell' })).toBe(false);

    const select = withBinding({ select: { selected: false }, drag: { targets: ['cell'] } });
    expect(isIntentOffered(select, { type: 'select', nodeId: 'piece' })).toBe(true);
    expect(isIntentOffered(select, { type: 'activate', nodeId: 'piece' })).toBe(false);
    const drop = (targetId: string) =>
      isIntentOffered(select, { type: 'drag-end', nodeId: 'piece', targetId });
    expect(drop('cell')).toBe(true);
    expect(drop('other')).toBe(false);
  });

  it('refuses nodes that are disabled, hidden, or gone', () => {
    const activate = { interaction: { activate: true } };
    const hidden = model(
      circle('a', { ...activate, visible: false }),
      { kind: 'group', id: 'g', visible: false, children: [circle('b', activate)] },
      { kind: 'group', id: 'h', children: [circle('c', activate)] },
    );
    const offered = (nodeId: string) => isIntentOffered(hidden, { type: 'activate', nodeId });
    expect(['a', 'b', 'c', 'undo', 'gone'].map(offered)).toEqual([
      false,
      false,
      true,
      false,
      false,
    ]);

    const target = model(
      circle('piece', { interaction: { drag: { targets: ['cell'] } } }),
      circle('cell', { visible: false }),
    );
    expect(isIntentOffered(target, { type: 'drag-end', nodeId: 'piece', targetId: 'cell' })).toBe(
      false,
    );
  });
});

describe('listOfferedIntents', () => {
  it('lists each action, and one drag for each target', () => {
    const offered = withBinding({
      select: { selected: false },
      drag: { targets: ['cell', 'other'] },
    });
    expect(listOfferedIntents(offered)).toEqual([
      { type: 'select', nodeId: 'piece' },
      { type: 'drag-end', nodeId: 'piece', targetId: 'cell' },
      { type: 'drag-end', nodeId: 'piece', targetId: 'other' },
      { type: 'activate', nodeId: 'pass' },
    ]);
  });
});

describe('findModelProblems for interactions', () => {
  it('accepts valid bindings', () => {
    expect(findModelProblems(withBinding({ activate: true }))).toEqual([]);
    expect(findModelProblems(withBinding({ drag: { targets: ['cell'] } }))).toEqual([]);
  });

  it.each([
    ['two meanings of a click', { activate: true, select: { selected: true } }, /but not both/],
    ['a target that does not exist', { drag: { targets: ['moon'] } }, /"moon", which does not/],
  ])('reports %s', (_name, binding, message) => {
    expect(findModelProblems(withBinding(binding))).toEqual([expect.stringMatching(message)]);
  });

  it('asks for labels on everything that players can use', () => {
    const unlabelled: WorldNode = {
      kind: 'shape',
      id: 'cell',
      form: { type: 'circle', radius: 1 },
    };
    expect(
      findModelProblems(
        model(circle('piece', { interaction: { drag: { targets: ['cell'] } } }), unlabelled),
      ),
    ).toEqual(['Players can use "cell", so it needs a label.']);
  });
});
