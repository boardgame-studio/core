import { isJsonValue } from '@boardgame-studio/game-sdk';
import { describe, expect, it } from 'vitest';
import {
  findModelProblems,
  findNode,
  walkNodes,
  type GamePresentationModel,
  type WorldNode,
} from '../src/index.js';

const nodes: readonly WorldNode[] = [
  {
    kind: 'group',
    id: 'board',
    x: 10,
    rotation: 45,
    children: [
      { kind: 'sprite', id: 'wood', asset: 'wood', width: 300, height: 200, label: 'Board' },
      {
        kind: 'group',
        id: 'pieces',
        children: [{ kind: 'shape', id: 'piece', form: { type: 'circle', radius: 5 } }],
      },
    ],
  },
  {
    kind: 'shape',
    id: 'arrow',
    form: {
      type: 'polygon',
      points: [
        { x: 0, y: 0 },
        { x: 5, y: 5 },
        { x: 0, y: 5 },
      ],
    },
    fill: '#aabbcc',
    stroke: { color: '#000000', width: 1 },
  },
];

const model: GamePresentationModel = {
  version: 1,
  revision: 3,
  world: { camera: { bounds: { x: 0, y: 0, width: 300, height: 200 } }, children: nodes },
  screen: {
    panels: [
      {
        kind: 'container',
        id: 'bar',
        layout: 'row',
        anchor: 'bottom',
        children: [
          { kind: 'text', id: 'turn', text: 'Your turn', size: 20, color: '#FFFFFF', opacity: 0.5 },
          { kind: 'button', id: 'pass', text: 'Pass', tone: 'primary' },
          {
            kind: 'card',
            id: 'hand-0',
            width: 60,
            height: 90,
            face: { text: 'Q', symbol: '♠', color: '#000000' },
            back: { asset: 'card-back' },
          },
          { kind: 'card', id: 'hand-1', width: 60, height: 90, face: null },
        ],
      },
    ],
  },
};

const withNode = (node: unknown) => ({ ...model, world: { children: [node] } });
const shape = { kind: 'shape', id: 'a', form: { type: 'circle', radius: 1 } };

describe('the presentation model', () => {
  it('is plain JSON data', () => {
    expect(findModelProblems(model)).toEqual([]);
    expect(isJsonValue(model)).toBe(true);
    expect(findModelProblems(JSON.parse(JSON.stringify(model)))).toEqual([]);
  });

  it('finds nodes at every depth', () => {
    expect([...walkNodes(model)].map(({ id }) => id)).toEqual([
      'board',
      'wood',
      'pieces',
      'piece',
      'arrow',
      'bar',
      'turn',
      'pass',
      'hand-0',
      'hand-1',
    ]);
    expect(findNode(model, 'piece')).toMatchObject({ form: { radius: 5 } });
    expect(findNode(model, 'nothing')).toBeNull();
  });
});

describe('findModelProblems', () => {
  it.each([
    ['another version', { ...model, version: 2 }, /^version: /],
    ['a missing ID', withNode({ ...shape, id: '' }), /^world\.children\.0\.id: /],
    ['an unknown kind', withNode({ ...shape, kind: 'video' }), /^world\.children\.0\.kind: /],
    ['an unknown property', withNode({ ...shape, url: 'x' }), /Unrecognized key: "url"/],
    ['a color by name', withNode({ ...shape, fill: 'red' }), /fill: Expected a color such as/],
    ['a size of zero', withNode({ ...shape, form: { type: 'circle', radius: 0 } }), /radius/],
    [
      'a problem inside a group',
      withNode({ kind: 'group', id: 'g', children: [{ ...shape, opacity: 2 }] }),
      /^world\.children\.0\.children\.0\.opacity: /,
    ],
    [
      'the same ID twice, also in another area',
      {
        ...withNode(shape),
        screen: { panels: [{ kind: 'container', id: 'p', layout: 'row', children: [shape] }] },
      },
      /^The ID "a" is used twice\.$/,
    ],
    [
      'a group on the screen',
      {
        ...model,
        screen: {
          panels: [
            {
              kind: 'container',
              id: 'p',
              layout: 'row',
              children: [{ kind: 'group', id: 'g', children: [] }],
            },
          ],
        },
      },
      /^screen\.panels\.0\.children\.0\.kind: /,
    ],
    ['something else', null, /./],
  ])('reports %s', (_name, broken, message) => {
    expect(findModelProblems(broken)).toEqual([expect.stringMatching(message)]);
  });
});
