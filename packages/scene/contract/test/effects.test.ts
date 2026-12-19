import { describe, expect, it } from 'vitest';
import {
  findEffectProblems,
  parallel,
  scheduleEffects,
  sequence,
  stagger,
  type GamePresentationModel,
  type PresentationEffect,
  type WorldNode,
} from '../src/index.js';

const move = (nodeId: string, duration?: number): PresentationEffect => ({
  kind: 'move',
  nodeId,
  ...(duration === undefined ? {} : { duration }),
});
const times = (effect: PresentationEffect) =>
  scheduleEffects(effect).effects.map(
    ({ effect: { nodeId }, start, end }) => `${nodeId} ${start}-${end}`,
  );

describe('scheduleEffects', () => {
  it('plays effects in sequence, in parallel, and nested', () => {
    const effect = sequence(
      move('a', 100),
      parallel(move('b', 50), sequence(move('c', 200), move('d', 10))),
      { kind: 'wait', duration: 5 },
      move('e'),
    );
    expect(times(effect)).toEqual(['a 0-100', 'b 100-150', 'c 100-300', 'd 300-310', 'e 315-615']);
    expect(scheduleEffects(effect).duration).toBe(615);
  });

  it('starts staggered effects one after another', () => {
    expect(times(stagger(20, [move('a', 50), move('b', 50), move('c', 50)]))).toEqual([
      'a 0-50',
      'b 20-70',
      'c 40-90',
    ]);
  });

  it('accepts nothing to play', () => {
    expect(scheduleEffects(sequence())).toEqual({ effects: [], duration: 0 });
    expect(scheduleEffects(parallel()).duration).toBe(0);
  });
});

describe('findEffectProblems', () => {
  const model = (...children: WorldNode[]): GamePresentationModel => ({
    version: 1,
    revision: 0,
    world: { children },
    screen: { panels: [] },
  });
  const card = (id: string): WorldNode => ({ kind: 'card', id, width: 1, height: 1, face: null });
  const before = model(card('stays'), card('leaves'));
  const after = model(card('stays'), card('arrives'));
  const problems = (effect: PresentationEffect) => findEffectProblems(effect, before, after);

  it('accepts effects that fit both models', () => {
    expect(
      problems(
        sequence(
          move('stays'),
          { kind: 'move', nodeId: 'arrives', from: 'leaves' },
          { kind: 'move', nodeId: 'leaves', to: 'stays' },
          { kind: 'fade', nodeId: 'arrives' },
          { kind: 'fade', nodeId: 'leaves' },
          { kind: 'flip', nodeId: 'stays' },
          { kind: 'highlight', nodeId: 'arrives' },
        ),
      ),
    ).toEqual([]);
  });

  it.each<[PresentationEffect, RegExp]>([
    [move('moon'), /needs a node of the new or the previous model/],
    [move('arrives'), /"arrives" needs "from"/],
    [move('leaves'), /"leaves" needs "to"/],
    [{ kind: 'move', nodeId: 'stays', to: 'moon' }, /"moon", which does not exist/],
    [{ kind: 'fade', nodeId: 'stays' }, /new or gone/],
    [{ kind: 'flip', nodeId: 'arrives' }, /card in both models/],
    [{ kind: 'highlight', nodeId: 'leaves' }, /node of the new model/],
  ])('reports %j', (effect, message) => {
    expect(problems(parallel(effect))).toEqual([expect.stringMatching(message)]);
  });
});
