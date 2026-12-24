import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  describeOptions,
  findBreakingChanges,
  mayBreak,
  nextBreakingVersion,
  type GameFacts,
} from '../src/index.js';

const facts = (options: z.ZodRawShape = {}, more: Partial<GameFacts> = {}): GameFacts => ({
  players: { min: 2, max: 4 },
  rulesVersion: 1,
  optionsSchema: describeOptions(z.strictObject(options)),
  ...more,
});

describe('findBreakingChanges', () => {
  it('finds other players and another version of the rules', () => {
    expect(findBreakingChanges(facts(), facts())).toEqual([]);
    const more = facts({}, { players: { min: 2, max: 5 }, rulesVersion: 2 });
    expect(findBreakingChanges(facts(), more)).toEqual([
      'The players changed from 2–4 to 2–5',
      'The version of the rules changed from 1 to 2',
    ]);
    const two = facts({}, { players: { min: 2, max: 2 } });
    expect(findBreakingChanges(two, facts())).toEqual(['The players changed from 2 to 2–4']);
  });

  it('finds options with which settings from before do not work', () => {
    const target = z.int().min(1).max(50);
    const before = facts({ target: target.default(20), mode: z.enum(['a', 'b']).default('a') });
    const after = facts({ target: target.max(30).default(20), title: z.string() });
    expect(findBreakingChanges(before, after)).toEqual([
      'The option "target" changed',
      'The option "mode" is gone',
      'The option "title" is new and has no default',
    ]);
    expect(findBreakingChanges(before, facts({ target, mode: z.enum(['a', 'b']) }))).toEqual([
      'The option "target" has no default any more',
      'The option "mode" has no default any more',
    ]);
    const nested = (name: string) => facts({ deck: z.object({ [name]: z.int() }).optional() });
    expect(findBreakingChanges(nested('title'), nested('description'))).toEqual([
      'The option "deck" changed',
    ]);
  });

  it('lets texts, defaults and new options with a default change', () => {
    const before = facts({ target: z.int().meta({ title: 'Goal' }).default(20) });
    const after = facts({
      fast: z.boolean().default(false),
      target: z.int().meta({ title: 'Target' }).describe('Points to win').default(30),
    });
    expect(findBreakingChanges(before, after)).toEqual([]);
    expect(findBreakingChanges(before, facts({}, { optionsSchema: null }))).toEqual([]);
  });
});

describe('the versions for a change that breaks', () => {
  it('are the major ones, and also the minor ones below 1.0.0', () => {
    expect(mayBreak('1.2.0', '1.3.0')).toBe(false);
    expect(mayBreak('1.2.0', '2.0.0')).toBe(true);
    expect(mayBreak('0.3.1', '0.3.2')).toBe(false);
    expect(mayBreak('0.3.1', '0.4.0')).toBe(true);
    expect(mayBreak('0.3.1', '1.0.0')).toBe(true);
    expect(nextBreakingVersion('1.2.3')).toBe('2.0.0');
    expect(nextBreakingVersion('0.3.1')).toBe('0.4.0');
  });
});
