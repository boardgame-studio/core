import { describe, expect, it } from 'vitest';
import { readSimulationProgress, writeSimulationProgress } from '../src/index.js';

const PROGRESS = { done: 5, matches: 20, failed: 1, left: 1200.5, threads: [3, 2] };

describe('the progress of a simulation', () => {
  it('is a line that another program reads', () => {
    const line = writeSimulationProgress(PROGRESS);
    expect(line).not.toContain('\n');
    expect(readSimulationProgress(line)).toEqual(PROGRESS);
  });

  it('is no other line', () => {
    const lines = ['', 'Building…', '{', '{}', 'null', JSON.stringify(PROGRESS)];
    const wrong = writeSimulationProgress({ ...PROGRESS, threads: [-1] });
    for (const line of [...lines, wrong]) expect(readSimulationProgress(line)).toBeNull();
  });
});
