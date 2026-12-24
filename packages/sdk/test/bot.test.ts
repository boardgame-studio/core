import { describe, expect, it } from 'vitest';
import {
  defineBots,
  describeBots,
  findBots,
  isBot,
  offerBots,
  RANDOM_BOT,
  randomBot,
} from '../src/index.js';

describe('isBot', () => {
  it('accepts an object with a chooseCommand method', () => {
    expect(isBot(randomBot)).toBe(true);
    expect(isBot({ chooseCommand: () => ({ type: 'PASS' }) })).toBe(true);
  });

  it.each([null, undefined, 3, 'bot', {}, { chooseCommand: 'no' }, () => ({})])(
    'refuses %o',
    (value) => {
      expect(isBot(value)).toBe(false);
    },
  );
});

describe('findBots', () => {
  it('offers the exports of a module without a list, in its order', () => {
    const careful = { chooseCommand: () => ({ type: 'WAIT' }) };
    const bots = findBots({ careful, VERSION: 2, helper: () => null, randomBot });
    expect([...bots.keys()]).toEqual(['careful', 'randomBot']);
    expect(bots.get('careful')).toEqual({ id: 'careful', name: 'careful', bot: careful });
  });

  it('offers the list of defineBots, and nothing else of the module', () => {
    const easy = { id: 'easy', name: 'Easy', bot: randomBot };
    const hard = { id: 'hard', name: 'Hard', description: 'Thinks longer.', bot: randomBot };
    const bots = findBots({ default: defineBots([hard, easy]), helper: randomBot });
    expect(describeBots(bots)).toEqual([
      { id: 'hard', name: 'Hard', description: 'Thinks longer.' },
      { id: 'easy', name: 'Easy', description: null },
    ]);
    expect(bots.get('easy')?.bot).toBe(randomBot);
  });

  it.each([
    ['must be a list', { easy: randomBot }],
    ['Bot 1 must be an object', ['easy']],
    ['Bot 1 needs "id"', [{ id: ' ', name: 'Easy', bot: randomBot }]],
    ['Bot 1 needs "name"', [{ id: 'easy', name: 'E'.repeat(61), bot: randomBot }]],
    ['Bot 1 needs "description"', [{ id: 'easy', name: 'Easy', description: 1, bot: randomBot }]],
    ['Bot 1 needs a "bot"', [{ id: 'easy', name: 'Easy', bot: {} }]],
    ['Two bots have the ID "a"', ['A', 'B'].map((name) => ({ id: 'a', name, bot: randomBot }))],
    ['at most 50', Array.from({ length: 51 }, () => null)],
  ])('refuses a list with a mistake: %s', (message, list) => {
    expect(() => findBots({ default: list })).toThrow(message);
  });

  it('returns no bots for a module without them', () => {
    expect(findBots({}).size).toBe(0);
  });
});

describe('offerBots', () => {
  const listed = { getAvailableActions: () => [] };
  const idsOf = (bots: Parameters<typeof offerBots>[1], game: object = listed) => [
    ...offerBots(game, bots).keys(),
  ];
  const own = (id: string, name: string) => findBots({ default: [{ id, name, bot: randomBot }] });

  it('adds the random player after the bots of a game that lists its actions', () => {
    expect(idsOf(new Map())).toEqual(['Random']);
    expect(idsOf(own('hard', 'Hard'))).toEqual(['hard', 'Random']);
    expect(idsOf(own('hard', 'Hard'), {})).toEqual(['hard']);
    expect(offerBots(listed, new Map()).get('Random')).toBe(RANDOM_BOT);
  });

  it('does not add it to a game with a random bot of its own', () => {
    expect(idsOf(own('random', 'Any move'))).toEqual(['random']);
    expect(idsOf(own('easy', 'Random'))).toEqual(['easy']);
  });
});
