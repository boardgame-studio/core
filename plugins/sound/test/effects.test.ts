import { describe, expect, it } from 'vitest';
import { chooseFile, toEffect, toGain } from '../src/audio/effects.js';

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

  it('is off at zero, and full at one', () => {
    expect([0, 0.5, 1].map(toGain)).toEqual([0, 0.25, 1]);
  });
});
