import { parseManifest } from '@boardgame-studio/sdk';
import { checkGame, createTestMatch, type TestMatchOptions } from '@boardgame-studio/core-testkit';
import { describe, expect, it } from 'vitest';
import manifest from '../../game.json' with { type: 'json' };
import game, { type Command, type State } from '../src/rules/index.js';

const ROLL: Command = { type: 'ROLL' };
const HOLD: Command = { type: 'HOLD' };

/** Starts a match and rolls the die. It tries seeds until the die shows the given value. */
function startWithRoll(value: number, from: TestMatchOptions<State>['from'] = (state) => state) {
  for (let seed = 0; seed < 1000; seed++) {
    const match = createTestMatch(game, { seed: `seed-${seed}`, from }).play(ROLL);
    const [event] = match.events;
    if (event?.type === 'DIE_ROLLED' && event.value === value) return match;
  }
  throw new Error(`No seed rolls ${value}.`);
}

describe('pig', () => {
  it('adds a roll to the points at risk, and HOLD keeps them', () => {
    startWithRoll(5)
      .expectState({ atRisk: 5 })
      .expectActive('ana')
      .play(HOLD)
      .expectState({ atRisk: 0, scores: { ana: 5, boris: 0 } })
      .expectActive('boris');
  });

  it('loses the points of the turn with a 1', () => {
    startWithRoll(1, (state) => ({ ...state, atRisk: 12 }))
      .expectState({ atRisk: 0, scores: { ana: 0 } })
      .expectActive('boris');
  });

  it('refuses to hold before the first roll', () => {
    createTestMatch(game).expectRefused('ana', HOLD, 'NOTHING_TO_KEEP');
  });

  it('ends when a player reaches the target', () => {
    createTestMatch(game, { from: (state) => ({ ...state, atRisk: 100 }) })
      .play(HOLD)
      .expectResult({ winners: ['ana'], scores: { ana: 100, boris: 0 } });
  });

  it('keeps the rules of the platform', () => {
    checkGame(game, {
      options: { target: 20 },
      invariants: { 'points are never negative': ({ atRisk }) => atRisk >= 0 },
    });
  });

  it('has a valid manifest', () => {
    expect(parseManifest(manifest)).toMatchObject({ ok: true });
  });
});
