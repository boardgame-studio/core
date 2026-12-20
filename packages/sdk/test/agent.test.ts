import { describe, expect, it } from 'vitest';
import { findAgents, isAgent, randomAgent } from '../src/index.js';

describe('isAgent', () => {
  it('accepts an object with a chooseCommand method', () => {
    expect(isAgent(randomAgent)).toBe(true);
    expect(isAgent({ chooseCommand: () => ({ type: 'PASS' }) })).toBe(true);
  });

  it.each([null, undefined, 3, 'agent', {}, { chooseCommand: 'no' }, () => ({})])(
    'refuses %o',
    (value) => {
      expect(isAgent(value)).toBe(false);
    },
  );
});

describe('findAgents', () => {
  it('returns the exported agents by name, in the order of the module', () => {
    const careful = { chooseCommand: () => ({ type: 'WAIT' }) };
    const agents = findAgents({ careful, VERSION: 2, helper: () => null, randomAgent });
    expect([...agents.keys()]).toEqual(['careful', 'randomAgent']);
    expect(agents.get('careful')).toBe(careful);
  });

  it('returns no agents for a module without them', () => {
    expect(findAgents({}).size).toBe(0);
  });
});
