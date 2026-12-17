import { describe, expect, it } from 'vitest';
import { finishPhaseFor, isJsonValue, isPhaseFinished, startPhase } from '../src/index.js';

describe('phases', () => {
  it('wait for several players, who finish in any order', () => {
    const start = startPhase('passing', ['ana', 'boris', 'ceca']);
    expect(start).toEqual({ name: 'passing', waitingFor: ['ana', 'boris', 'ceca'] });

    const afterBoris = finishPhaseFor(start, 'boris');
    expect(afterBoris.waitingFor).toEqual(['ana', 'ceca']);
    expect(isPhaseFinished(afterBoris)).toBe(false);

    const done = finishPhaseFor(finishPhaseFor(afterBoris, 'ceca'), 'ana');
    expect(isPhaseFinished(done)).toBe(true);
    expect(start.waitingFor).toHaveLength(3);
  });

  it('ignore a player who has already finished', () => {
    const phase = startPhase('passing', ['ana']);
    expect(finishPhaseFor(phase, 'boris')).toEqual(phase);
  });

  it('are plain JSON data', () => {
    expect(isJsonValue(startPhase('passing', ['ana']))).toBe(true);
  });
});
