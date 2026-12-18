import { parsePluginManifest } from '@boardgame-studio/game-sdk';
import { findModelProblems, type WorldNode } from '@boardgame-studio/presentation-contract';
import { describe, expect, it } from 'vitest';
import manifest from '../plugin.json' with { type: 'json' };
import { drawBoard, placeNodeId, placeOfNode } from '../src/presentation/index.js';
import {
  areAdjacent,
  createLine,
  findBoardProblems,
  findPath,
  findReachable,
  findSurroundedRegions,
  getDistance,
  getNeighbors,
  isConnected,
  type BoardGraph,
} from '../src/rules/index.js';

/**
 * a - b - c
 * |   |   |
 * d - e - f
 *
 * Region "left" is a, b, e, d. Region "right" is b, c, f, e.
 */
type Place = 'a' | 'b' | 'c' | 'd' | 'e' | 'f';
const board: BoardGraph<Place> = {
  places: ['a', 'b', 'c', 'd', 'e', 'f'],
  links: [
    ['a', 'b'],
    ['b', 'c'],
    ['d', 'e'],
    ['e', 'f'],
    ['a', 'd'],
    ['b', 'e'],
    ['c', 'f'],
  ],
  regions: [
    { id: 'left', border: ['a', 'b', 'e', 'd'] },
    { id: 'right', border: ['b', 'c', 'f', 'e'] },
  ],
};

describe('the board graph plugin', () => {
  it('has a valid manifest', () => {
    expect(parsePluginManifest(manifest)).toMatchObject({
      ok: true,
      manifest: { id: 'board-graph' },
    });
  });

  it('finds no problems in a correct board', () => {
    expect(findBoardProblems(board)).toEqual([]);
    expect(findBoardProblems(createLine(['x', 'y', 'z']))).toEqual([]);
  });

  it('finds the mistakes of a board', () => {
    const broken: BoardGraph = {
      places: ['a', 'b', 'c', 'a'],
      links: [
        ['a', 'b'],
        ['b', 'a'],
        ['a', 'q'],
        ['c', 'c'],
      ],
      regions: [
        { id: 'open', border: ['a', 'b', 'c'] },
        { id: 'open', border: ['a', 'b'] },
      ],
    };
    expect(findBoardProblems(broken)).toEqual([
      'The place "a" is listed twice.',
      '"b" and "a" are linked twice.',
      'A link uses "q", which is not a place.',
      '"c" is linked to itself.',
      'The region "open" is not closed between "b" and "c".',
      'The region "open" is not closed between "c" and "a".',
      'The region "open" is listed twice.',
      'The region "open" needs at least three places.',
    ]);
  });

  it('knows which places are adjacent, in the order of the board', () => {
    expect(getNeighbors(board, 'e')).toEqual(['b', 'd', 'f']);
    expect(areAdjacent(board, 'a', 'd')).toBe(true);
    expect(areAdjacent(board, 'a', 'e')).toBe(false);
    expect(getNeighbors(createLine(['x', 'y', 'z']), 'y')).toEqual(['x', 'z']);
    // A line does not wrap around.
    expect(areAdjacent(createLine(['x', 'y', 'z']), 'x', 'z')).toBe(false);
  });

  it('finds what a start reaches through held places', () => {
    const held = new Set<Place>(['b', 'c']);
    expect([...findReachable(board, ['a'], (place) => held.has(place))].sort()).toEqual([
      'a',
      'b',
      'c',
    ]);
    // A free place next to the held area is connected, one further away is not.
    expect(isConnected(board, 'f', ['a'], (place) => held.has(place))).toBe(true);
    expect(isConnected(board, 'e', ['a'], (place) => held.has(place))).toBe(true);
    expect(isConnected(board, 'f', ['a'], () => false)).toBe(false);
    expect(isConnected(board, 'a', ['a'], () => false)).toBe(true);
  });

  it('finds surrounded regions', () => {
    const held = new Set<Place>(['a', 'b', 'd', 'e']);
    expect(findSurroundedRegions(board, (place) => held.has(place))).toEqual(['left']);
    expect(findSurroundedRegions(board, () => true)).toEqual(['left', 'right']);
  });

  it('finds the shortest path, and prefers places earlier on the board', () => {
    expect(findPath(board, 'a', 'f')).toEqual(['a', 'b', 'c', 'f']);
    expect(findPath(board, 'a', 'f', (place) => place !== 'b')).toEqual(['a', 'd', 'e', 'f']);
    expect(findPath(board, 'a', 'f', () => false)).toBeNull();
    expect(getDistance(board, 'a', 'a')).toBe(0);
    expect(getDistance(board, 'd', 'c')).toBe(3);
  });
});

describe('the drawing of a board', () => {
  const positions = {
    a: { x: 0, y: 0 },
    b: { x: 100, y: 0 },
    c: { x: 200, y: 0 },
    d: { x: 0, y: 100 },
    e: { x: 100, y: 100 },
    f: { x: 200, y: 100 },
  };
  const group = drawBoard({
    id: 'board',
    board,
    positions,
    choices: ['c'],
    style: { regionColor: '#ddeeff' },
    regionFill: (region) => (region === 'left' ? '#ff0000' : undefined),
    fill: (place) => (place === 'a' ? '#123456' : undefined),
  });
  const children = group.kind === 'group' ? group.children : [];
  const find = (id: string) => children.find((node) => node.id === id);

  it('is a valid model', () => {
    expect(
      findModelProblems({
        version: 1,
        revision: 0,
        world: { children: [group] },
        screen: { panels: [] },
      }),
    ).toEqual([]);
  });

  it('has regions, links and places', () => {
    expect(children).toHaveLength(2 + 7 + 6);
    expect(find('board-region-left')).toMatchObject({ fill: '#ff0000' });
    expect(find('board-region-right')).toMatchObject({ fill: '#ddeeff' });
    expect(find(placeNodeId('board', 'a'))).toMatchObject({ fill: '#123456', x: 0, y: 0 });
  });

  it('offers only the chosen places', () => {
    const usable = children.filter((node: WorldNode) => node.interaction?.activate);
    expect(usable.map(({ id }) => id)).toEqual(['board-place-c']);
    expect(placeOfNode(board, 'board', 'board-place-c')).toBe('c');
    expect(placeOfNode(board, 'board', 'board-place-q')).toBeNull();
    expect(placeOfNode(board, 'board', 'other')).toBeNull();
  });
});
