import { describe, expect, it } from 'vitest';
import { chooseFile, findStart, toEffect, toGain } from '../src/audio/effects.js';

describe('an effect', () => {
  it('can be a file, some files, or more', () => {
    expect(toEffect('drop')).toEqual({
      files: ['drop'],
      volume: 1,
      pitch: 0.04,
      isImportant: false,
    });
    expect(toEffect(['a', 'b']).files).toEqual(['a', 'b']);
    expect(toEffect({ files: 'win', isImportant: true, pitch: 0 })).toMatchObject({
      files: ['win'],
      pitch: 0,
      isImportant: true,
    });
  });

  it('never plays the same of several files twice in a row', () => {
    let last: string | undefined;
    for (let index = 0; index < 50; index++) {
      const next = chooseFile(['a', 'b', 'c'], last);
      expect(next).toBeDefined();
      expect(next).not.toBe(last);
      last = next;
    }
    expect(chooseFile(['only'], 'only')).toBe('only');
    expect(chooseFile([], undefined)).toBeUndefined();
  });

  it('begins after the silence of its recording', () => {
    const samples = new Float32Array(1000);
    samples.fill(0.001, 100);
    samples[500] = 0.5;
    expect(findStart(samples, 1000)).toBeCloseTo(0.49);
    samples[0] = 0.5;
    expect(findStart(samples, 1000)).toBe(0);
    expect(findStart(new Float32Array(10), 1000)).toBe(0);
  });

  it('is off at zero, and full at one', () => {
    expect([0, 0.5, 1].map(toGain)).toEqual([0, 0.25, 1]);
  });
});
